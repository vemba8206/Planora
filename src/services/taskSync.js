import { getSupabase, isSupabaseConfigured } from "../lib/supabase";

export const TASKS_KEY = "planora.tasks.v1";
export const BACKUP_KEY = "planora.tasks.backup.v1";
export const SAVED_AT_KEY = "planora.savedAt";
const PENDING_SYNC_KEY = "planora.tasks.pendingSync";

const SYNC_DEBOUNCE_MS = 500;

let syncTimer = null;
let syncInFlight = null;

async function ensureAuth() {
  const supabase = getSupabase();
  if (!supabase) return null;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return session;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) {
    console.warn("[taskSync] Anonymous auth failed:", error.message);
    return null;
  }
  return data.session;
}

async function fetchRemoteSnapshot() {
  if (!isSupabaseConfigured() || !navigator.onLine) return null;

  const supabase = getSupabase();
  const session = await ensureAuth();
  if (!session) return null;

  const { data, error } = await supabase
    .from("user_tasks")
    .select("tasks, updated_at")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error) {
    console.warn("[taskSync] Fetch failed:", error.message);
    return null;
  }

  if (!data) return { tasks: [], updatedAt: null };
  return { tasks: data.tasks ?? [], updatedAt: data.updated_at };
}

async function pushRemoteSnapshot(tasks) {
  if (!isSupabaseConfigured() || !navigator.onLine) {
    localStorage.setItem(PENDING_SYNC_KEY, "1");
    return false;
  }

  const supabase = getSupabase();
  const session = await ensureAuth();
  if (!session) {
    localStorage.setItem(PENDING_SYNC_KEY, "1");
    return false;
  }

  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from("user_tasks").upsert(
    {
      user_id: session.user.id,
      tasks,
      updated_at: updatedAt,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    console.warn("[taskSync] Push failed:", error.message);
    localStorage.setItem(PENDING_SYNC_KEY, "1");
    return false;
  }

  localStorage.removeItem(PENDING_SYNC_KEY);
  return true;
}

function hasPendingSync() {
  return localStorage.getItem(PENDING_SYNC_KEY) === "1";
}

/**
 * Collection-level last-write-wins merge.
 * Pending local changes always win over remote when offline edits exist.
 */
export function resolveMergedTasks(localTasks, localSavedAt, remoteTasks, remoteUpdatedAt) {
  const pending = hasPendingSync();

  if (!remoteUpdatedAt) {
    return pending || localTasks.length ? localTasks : remoteTasks ?? [];
  }

  if (pending) return localTasks;

  if (!localSavedAt) return remoteTasks;

  const localTime = Date.parse(localSavedAt);
  const remoteTime = Date.parse(remoteUpdatedAt);

  if (Number.isNaN(localTime)) return remoteTasks;
  if (Number.isNaN(remoteTime)) return localTasks;

  return remoteTime > localTime ? remoteTasks : localTasks;
}

/** Startup hydration: local cache first, then merge with Supabase when available. */
export async function hydrateFromCloud(localTasks, localSavedAt) {
  if (!isSupabaseConfigured()) return { tasks: localTasks, pushLocal: false };

  const remote = await fetchRemoteSnapshot();
  if (!remote) return { tasks: localTasks, pushLocal: hasPendingSync() };

  const merged = resolveMergedTasks(localTasks, localSavedAt, remote.tasks, remote.updatedAt);
  const pushLocal =
    hasPendingSync() ||
    (localSavedAt &&
      remote.updatedAt &&
      Date.parse(localSavedAt) > Date.parse(remote.updatedAt));

  return { tasks: merged, pushLocal: pushLocal || merged === localTasks && hasPendingSync() };
}

/** Debounced async push — called from persistTasks after the local cache write. */
export function scheduleCloudSync(tasks) {
  if (!isSupabaseConfigured()) return;

  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    flushCloudSync(tasks);
  }, SYNC_DEBOUNCE_MS);
}

/** Immediate push — used on reconnect and after startup when local is newer. */
export function flushCloudSync(tasks) {
  if (!isSupabaseConfigured()) return Promise.resolve(false);

  const snapshot = tasks ?? null;
  if (syncInFlight) {
    return syncInFlight.then(() => flushCloudSync(snapshot));
  }

  syncInFlight = (async () => {
    if (!snapshot) return false;
    return pushRemoteSnapshot(snapshot);
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

/** Register a window "online" listener to flush pending changes. */
export function initOnlineSync(getTasks) {
  if (!isSupabaseConfigured()) return () => {};

  function handleOnline() {
    const tasks = getTasks();
    if (tasks) flushCloudSync(tasks);
  }

  window.addEventListener("online", handleOnline);
  return () => window.removeEventListener("online", handleOnline);
}

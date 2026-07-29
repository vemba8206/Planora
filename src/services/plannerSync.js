import { getSupabase, isSupabaseConfigured } from "../lib/supabase";

const WORKSPACE_ID = import.meta.env.VITE_PLANNER_WORKSPACE_ID || "default";
const TABLE = "planner_data";
const SAVE_DEBOUNCE_MS = 500;

export const DEFAULT_SETTINGS = {
  defaultDayEnd: "04:00",
  dayEnds: {},
  completedDays: {},
};

export const EMPTY_PLANNER = {
  tasks: [],
  milestones: [],
  library: [],
  settings: DEFAULT_SETTINGS,
  theme: "dark",
};

let saveTimer = null;
let saveInFlight = null;
let lastPushedSnapshot = null;
let ignoreRealtimeUntil = 0;

export function getWorkspaceId() {
  return WORKSPACE_ID;
}

function normalizeRow(row) {
  if (!row) return { ...EMPTY_PLANNER, updatedAt: null };
  return {
    tasks: Array.isArray(row.tasks) ? row.tasks : [],
    milestones: Array.isArray(row.milestones) ? row.milestones : [],
    library: Array.isArray(row.library) ? row.library : [],
    settings: { ...DEFAULT_SETTINGS, ...(row.settings || {}) },
    theme: row.theme === "light" ? "light" : "dark",
    updatedAt: row.updated_at || null,
  };
}

/** Fetch the full planner snapshot from Supabase on startup. */
export async function fetchPlannerData() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured");
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from(TABLE)
    .select("tasks, milestones, library, settings, theme, updated_at")
    .eq("workspace_id", WORKSPACE_ID)
    .maybeSingle();

  if (error) {
    console.warn("[plannerSync] Fetch failed:", error.message);
    throw error;
  }

  return normalizeRow(data);
}

/** Upsert the full planner snapshot (debounced by scheduleSave). */
export async function savePlannerData(data) {
  if (!isSupabaseConfigured()) return false;

  const supabase = getSupabase();
  const updatedAt = new Date().toISOString();
  const payload = {
    workspace_id: WORKSPACE_ID,
    tasks: data.tasks ?? [],
    milestones: data.milestones ?? [],
    library: data.library ?? [],
    settings: data.settings ?? DEFAULT_SETTINGS,
    theme: data.theme === "light" ? "light" : "dark",
    updated_at: updatedAt,
  };

  lastPushedSnapshot = JSON.stringify(payload);
  ignoreRealtimeUntil = Date.now() + 1500;

  const { error } = await supabase.from(TABLE).upsert(payload, { onConflict: "workspace_id" });

  if (error) {
    console.warn("[plannerSync] Save failed:", error.message);
    return false;
  }

  return updatedAt;
}

/** Debounced save — coalesces rapid local edits into one upsert. */
export function scheduleSave(data) {
  if (!isSupabaseConfigured()) return Promise.resolve(null);

  if (saveTimer) window.clearTimeout(saveTimer);

  return new Promise((resolve) => {
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      if (saveInFlight) {
        saveInFlight.then(() => savePlannerData(data).then(resolve));
        return;
      }
      saveInFlight = savePlannerData(data).finally(() => {
        saveInFlight = null;
      });
      saveInFlight.then(resolve);
    }, SAVE_DEBOUNCE_MS);
  });
}

/** Immediate save — used for reset and reconnect flush. */
export function flushSave(data) {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  return savePlannerData(data);
}

/** Reset planner data in Supabase to empty defaults. */
export async function resetPlannerData() {
  return flushSave(EMPTY_PLANNER);
}

function isOwnEcho(row) {
  if (Date.now() < ignoreRealtimeUntil) return true;
  if (!lastPushedSnapshot) return false;
  return JSON.stringify({
    workspace_id: WORKSPACE_ID,
    tasks: row.tasks ?? [],
    milestones: row.milestones ?? [],
    library: row.library ?? [],
    settings: row.settings ?? DEFAULT_SETTINGS,
    theme: row.theme === "light" ? "light" : "dark",
    updated_at: row.updated_at,
  }) === lastPushedSnapshot;
}

/**
 * Subscribe to postgres_changes on planner_data for this workspace.
 * Returns an unsubscribe function.
 */
export function subscribePlannerData(onRemoteUpdate) {
  if (!isSupabaseConfigured()) return () => {};

  const supabase = getSupabase();
  const channel = supabase
    .channel(`planner-${WORKSPACE_ID}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: TABLE,
        filter: `workspace_id=eq.${WORKSPACE_ID}`,
      },
      (payload) => {
        const row = payload.new;
        if (!row || isOwnEcho(row)) return;
        onRemoteUpdate(normalizeRow(row));
      },
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/** Flush pending save when connectivity returns. */
export function initOnlineSync(getData) {
  if (!isSupabaseConfigured()) return () => {};

  function handleOnline() {
    const data = getData();
    if (data) flushSave(data);
  }

  window.addEventListener("online", handleOnline);
  return () => window.removeEventListener("online", handleOnline);
}

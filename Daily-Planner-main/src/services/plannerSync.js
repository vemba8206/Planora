/**
 * plannerSync.js
 *
 * Data layer for Planora.
 *
 * Architecture:
 *   User Action → React State → LocalStorage (immediate) → Supabase (background)
 *
 * LocalStorage is ALWAYS the primary source of truth.
 * Supabase is a background enhancement that never blocks the UI.
 */

import { getSupabase, isSupabaseConfigured } from "../lib/supabase";
import { clearLocalData, loadLocalData, saveLocalData } from "./localStore";


// ─── Constants ────────────────────────────────────────────────────────────────

const WORKSPACE_ID = import.meta.env.VITE_PLANNER_WORKSPACE_ID || "default";
const TABLE = "planner_data";
const SAVE_DEBOUNCE_MS = 800;

// LocalStorage keys
const LS_KEY = "planora.planner.v2";
const LS_BACKUP_KEY = "planora.planner.v2.backup";

// ─── Defaults ─────────────────────────────────────────────────────────────────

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

// ─── Module-level sync state ──────────────────────────────────────────────────

let saveTimer = null;
let savePromiseResolvers = []; // Pending resolve callbacks for scheduleSave callers
let saveInFlight = null;
let lastPushedJson = null;
let ignoreRealtimeUntil = 0;

// ─── LocalStorage helpers (delegated to localStore.js) ───────────────────────

/**
 * Read the full planner snapshot from LocalStorage.
 * Falls back to per-key reading using localStore's granular keys.
 * Returns EMPTY_PLANNER shape if nothing is stored.
 */
function readLocalStorage() {
  return loadLocalData(); // Always returns a valid object, never throws
}

/**
 * Write to LocalStorage using localStore's granular keys.
 * Also writes a single-blob backup for extra resilience.
 */
function writeLocalStorage(data) {
  saveLocalData({
    tasks:      data.tasks      ?? [],
    milestones: data.milestones ?? [],
    library:    data.library    ?? [],
    settings:   data.settings   ?? DEFAULT_SETTINGS,
    theme:      data.theme      ?? "dark",
  });
  // Also write a single-blob backup for corruption recovery
  try {
    localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function clearLocalStorage() {
  clearLocalData();
  try {
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem(LS_BACKUP_KEY);
  } catch {
    // ignore
  }
}

// ─── Normalize helpers ────────────────────────────────────────────────────────

function normalizeData(raw) {
  if (!raw || typeof raw !== "object") return { ...EMPTY_PLANNER };
  return {
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
    library: Array.isArray(raw.library) ? raw.library : [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    theme: raw.theme === "light" ? "light" : "dark",
    // localStore.js uses "savedAt"; remote rows use "updated_at"; we normalize to "updatedAt"
    updatedAt: raw.updatedAt || raw.savedAt || raw.updated_at || null,
  };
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

// ─── Primary: load from LocalStorage ─────────────────────────────────────────

/**
 * Load the planner snapshot from LocalStorage.
 *
 * Delegates to localStore.js which reads granular per-field keys.
 * Always returns a valid object — never throws, never returns null.
 */
export function loadPlannerData() {
  const local = readLocalStorage(); // loadLocalData() — always valid
  return normalizeData(local);
}

/**
 * Persist data to LocalStorage immediately.
 * This is called on every state change to ensure nothing is ever lost.
 */
export function persistLocally(data) {
  const snapshot = {
    tasks: data.tasks ?? [],
    milestones: data.milestones ?? [],
    library: data.libraryTasks ?? data.library ?? [],
    settings: data.settings ?? DEFAULT_SETTINGS,
    theme: data.theme === "light" ? "light" : "dark",
    updatedAt: new Date().toISOString(),
  };
  writeLocalStorage(snapshot);
}

// ─── Secondary: fetch from Supabase ──────────────────────────────────────────

/**
 * Try to fetch the latest snapshot from Supabase.
 * Returns null (never throws) if Supabase is not configured or fails.
 * Callers merge this with LocalStorage data using timestamp comparison.
 */
export async function fetchRemoteData() {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from(TABLE)
      .select("tasks, milestones, library, settings, theme, updated_at")
      .eq("workspace_id", WORKSPACE_ID)
      .maybeSingle();

    if (error) {
      console.warn("[plannerSync] Remote fetch failed:", error.message);
      return null;
    }

    return normalizeRow(data);
  } catch (err) {
    console.warn("[plannerSync] Remote fetch error:", err.message);
    return null;
  }
}

// ─── Background save to Supabase ─────────────────────────────────────────────

/** Push a snapshot to Supabase. Returns the updatedAt timestamp, or null on failure. */
async function pushToSupabase(data) {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = getSupabase();
    const updatedAt = new Date().toISOString();
    const payload = {
      workspace_id: WORKSPACE_ID,
      tasks: data.tasks ?? [],
      milestones: data.milestones ?? [],
      library: data.library ?? data.libraryTasks ?? [],
      settings: data.settings ?? DEFAULT_SETTINGS,
      theme: data.theme === "light" ? "light" : "dark",
      updated_at: updatedAt,
    };

    // Record what we pushed so realtime echo suppression works
    lastPushedJson = JSON.stringify(payload);
    ignoreRealtimeUntil = Date.now() + 2000;

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "workspace_id" });

    if (error) {
      console.warn("[plannerSync] Remote save failed:", error.message);
      return null;
    }

    return updatedAt;
  } catch (err) {
    console.warn("[plannerSync] Remote save error:", err.message);
    return null;
  }
}

/**
 * Debounced cloud save.
 *
 * - Cancels the pending timer each time so rapid edits coalesce into one upsert.
 * - Resolves ALL pending callers when the save completes (including those
 *   whose timers were cancelled).
 * - Never rejects — failures are swallowed and logged.
 */
export function scheduleSave(data) {
  if (!isSupabaseConfigured()) return Promise.resolve(null);

  return new Promise((resolve) => {
    // Queue this caller's resolve so it fires after the eventual save
    savePromiseResolvers.push(resolve);

    // Reset the debounce window
    if (saveTimer) window.clearTimeout(saveTimer);

    saveTimer = window.setTimeout(async () => {
      saveTimer = null;

      // Wait for any in-flight save to finish first
      if (saveInFlight) {
        await saveInFlight;
      }

      const resolvers = savePromiseResolvers;
      savePromiseResolvers = [];

      saveInFlight = pushToSupabase(data).finally(() => {
        saveInFlight = null;
      });

      const updatedAt = await saveInFlight;

      // Resolve every caller that accumulated during this debounce window
      for (const r of resolvers) r(updatedAt);
    }, SAVE_DEBOUNCE_MS);
  });
}

/**
 * Immediate save — bypasses debounce.
 * Used for: reset, reconnect flush.
 * Returns the updatedAt timestamp or null.
 */
export async function flushSave(data) {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }

  // Resolve any pending callers with null before flushing
  const resolvers = savePromiseResolvers;
  savePromiseResolvers = [];
  for (const r of resolvers) r(null);

  return pushToSupabase(data);
}

/**
 * Reset: clear LocalStorage and push EMPTY_PLANNER to Supabase.
 */
export async function resetPlannerData() {
  clearLocalStorage();
  persistLocally(EMPTY_PLANNER);
  return flushSave(EMPTY_PLANNER);
}

// ─── Echo suppression for realtime ───────────────────────────────────────────

function isOwnEcho(row) {
  if (Date.now() < ignoreRealtimeUntil) return true;
  if (!lastPushedJson) return false;
  const candidate = JSON.stringify({
    workspace_id: WORKSPACE_ID,
    tasks: row.tasks ?? [],
    milestones: row.milestones ?? [],
    library: row.library ?? [],
    settings: row.settings ?? DEFAULT_SETTINGS,
    theme: row.theme === "light" ? "light" : "dark",
    updated_at: row.updated_at,
  });
  return candidate === lastPushedJson;
}

// ─── Realtime subscription ────────────────────────────────────────────────────

/**
 * Subscribe to Supabase realtime changes for cross-device sync.
 * Returns an unsubscribe function.
 * No-ops if Supabase is not configured.
 */
export function subscribePlannerData(onRemoteUpdate) {
  if (!isSupabaseConfigured()) return () => {};

  try {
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
      try {
        supabase.removeChannel(channel);
      } catch {
        // ignore cleanup errors
      }
    };
  } catch (err) {
    console.warn("[plannerSync] Realtime subscription failed:", err.message);
    return () => {};
  }
}

// ─── Online reconnect flush ───────────────────────────────────────────────────

/**
 * Register a listener that flushes LocalStorage → Supabase when the browser
 * comes back online after being offline.
 * Returns a cleanup function.
 */
export function initOnlineSync(getData) {
  if (!isSupabaseConfigured()) return () => {};

  function handleOnline() {
    const data = getData();
    if (data) {
      flushSave(data).catch(() => {
        // ignore — best effort
      });
    }
  }

  window.addEventListener("online", handleOnline);
  return () => window.removeEventListener("online", handleOnline);
}

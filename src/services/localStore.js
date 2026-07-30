/**
 * localStore.js
 *
 * LocalStorage persistence for Planora.
 *
 * This is the PRIMARY persistence layer. Every state change writes here
 * immediately and synchronously. Supabase is a secondary cloud backup that
 * operates in the background and can fail without affecting the user.
 *
 * All operations are wrapped in try/catch so errors (quota exceeded,
 * private-browsing restrictions, corrupted JSON) never crash the app.
 */

// Key names use v2 to avoid conflicts with any leftover keys from earlier
// iterations of this codebase that may exist in the browser.
const KEYS = {
  tasks:      "planora.tasks.v2",
  milestones: "planora.milestones.v2",
  library:    "planora.library.v2",
  settings:   "planora.settings.v2",
  theme:      "planora.theme.v2",
  savedAt:    "planora.savedAt.v2",
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Silently swallow — quota exceeded or storage disabled in this browser.
  }
}

/**
 * Read the full planner snapshot from localStorage.
 * Always returns a valid shape; never throws.
 */
export function loadLocalData() {
  return {
    tasks:      read(KEYS.tasks,      []),
    milestones: read(KEYS.milestones, []),
    library:    read(KEYS.library,    []),
    settings:   read(KEYS.settings,   null), // null → PlannerContext applies DEFAULT_SETTINGS
    theme:      read(KEYS.theme,      "dark"),
    savedAt:    read(KEYS.savedAt,    null),
  };
}

/**
 * Write the full planner snapshot to localStorage.
 * Returns the ISO timestamp that was written (used as the savedAt marker).
 */
export function saveLocalData({ tasks, milestones, library, settings, theme }) {
  const savedAt = new Date().toISOString();
  write(KEYS.tasks,      tasks);
  write(KEYS.milestones, milestones);
  write(KEYS.library,    library);
  write(KEYS.settings,   settings);
  write(KEYS.theme,      theme);
  write(KEYS.savedAt,    savedAt);
  return savedAt;
}

/**
 * Remove all Planora keys from localStorage.
 * Called when the user resets the planner.
 */
export function clearLocalData() {
  Object.values(KEYS).forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore — if removal fails the key will simply be overwritten on next save.
    }
  });
}

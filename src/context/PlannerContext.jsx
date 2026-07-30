/**
 * PlannerContext.jsx
 *
 * Central state store for Planora.
 *
 * Load order:
 *   1. LocalStorage  → instant, always available, primary source of truth
 *   2. Supabase      → background fetch; applied only if remote is newer
 *
 * Save order:
 *   1. LocalStorage  → immediate on every state change
 *   2. Supabase      → debounced background push (non-blocking)
 *
 * The app is fully functional with no internet connection.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_SETTINGS,
  EMPTY_PLANNER,
  fetchRemoteData,
  flushSave,
  initOnlineSync,
  loadPlannerData,
  persistLocally,
  resetPlannerData,
  scheduleSave,
  subscribePlannerData,
} from "../services/plannerSync";
import { localDateKey } from "../utils/date";
import {
  createTask,
  refreshExpiredTaskWindows,
  removeStaleIncompleteTasks,
  updateTaskValues,
} from "../utils/tasks";

const PlannerContext = createContext(null);

// ─── Normalizers ──────────────────────────────────────────────────────────────

function normalizeSettings(parsed) {
  return {
    ...DEFAULT_SETTINGS,
    ...(parsed || {}),
    defaultDayEnd:
      parsed?.defaultDayEnd && parsed.defaultDayEnd !== "00:00"
        ? parsed.defaultDayEnd
        : DEFAULT_SETTINGS.defaultDayEnd,
    dayEnds: { ...(parsed?.dayEnds || {}) },
    completedDays: { ...(parsed?.completedDays || {}) },
  };
}

function normalizeMilestone(value = {}) {
  return {
    id: value.id || crypto.randomUUID(),
    taskId: value.taskId || "",
    libraryTaskId: value.libraryTaskId || "",
    date: value.date || localDateKey(),
    target: String(value.target || "").trim(),
    completed: Boolean(value.completed),
    createdAt: value.createdAt || new Date().toISOString(),
  };
}

function normalizeLibraryTask(value = {}) {
  return {
    id: value.id || crypto.randomUUID(),
    title: String(value.title || "").trim(),
    active: value.active !== false,
    createdAt: value.createdAt || new Date().toISOString(),
  };
}

function normalizeTasks(rawTasks, getDayEnd) {
  if (!Array.isArray(rawTasks)) return [];
  return rawTasks.map((task) => createTask(task, getDayEnd));
}

// ─── Timestamp comparison ─────────────────────────────────────────────────────

function isNewer(remoteAt, localAt) {
  if (!remoteAt) return false;
  if (!localAt) return true;
  return new Date(remoteAt) > new Date(localAt);
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PlannerProvider({ children }) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [tasks, setTasks] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [libraryTasks, setLibraryTasks] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState("dark");
  const [savedAt, setSavedAt] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState(null);

  // ── Refs ───────────────────────────────────────────────────────────────────
  // Tracks whether the last state update came from a remote source,
  // so the cloud-sync effect can skip it (echo suppression).
  const isRemoteUpdateRef = useRef(false);

  // Always reflects the current state for callbacks that capture it by ref.
  // savedAt is included so the realtime handler can compare timestamps.
  const dataRef = useRef({ tasks, milestones, libraryTasks, settings, theme, savedAt });
  dataRef.current = { tasks, milestones, libraryTasks, settings, theme, savedAt };

  // ── Derived ────────────────────────────────────────────────────────────────
  const getDayEnd = useCallback(
    (dateKey) => settings.dayEnds[dateKey] || settings.defaultDayEnd,
    [settings],
  );

  // ── Apply a remote snapshot to local state ─────────────────────────────────
  const applyRemoteData = useCallback((data) => {
    isRemoteUpdateRef.current = true;
    const dayEnd = (dateKey) =>
      data.settings?.dayEnds?.[dateKey] ||
      data.settings?.defaultDayEnd ||
      DEFAULT_SETTINGS.defaultDayEnd;

    setTasks(
      removeStaleIncompleteTasks(normalizeTasks(data.tasks, dayEnd), dayEnd),
    );
    setMilestones(
      (data.milestones || [])
        .map(normalizeMilestone)
        .filter((m) => (m.taskId || m.libraryTaskId) && m.target),
    );
    setLibraryTasks(
      (data.library || []).map(normalizeLibraryTask).filter((t) => t.title),
    );
    setSettings(normalizeSettings(data.settings));
    setTheme(data.theme === "light" ? "light" : "dark");
    if (data.updatedAt) setSavedAt(data.updatedAt);
  }, []);

  // ── Apply a local snapshot (from localStorage) to state ───────────────────
  const applyLocalData = useCallback(
    (data, dayEndFn) => {
      const de = dayEndFn || getDayEnd;
      setTasks(
        removeStaleIncompleteTasks(normalizeTasks(data.tasks, de), de),
      );
      setMilestones(
        (data.milestones || [])
          .map(normalizeMilestone)
          .filter((m) => (m.taskId || m.libraryTaskId) && m.target),
      );
      setLibraryTasks(
        (data.library || []).map(normalizeLibraryTask).filter((t) => t.title),
      );
      setSettings(normalizeSettings(data.settings));
      setTheme(data.theme === "light" ? "light" : "dark");
      if (data.updatedAt) setSavedAt(data.updatedAt);
    },
    [getDayEnd],
  );

  // ── Step 1: Load from LocalStorage immediately on mount ───────────────────
  useEffect(() => {
    const local = loadPlannerData();
    const localDayEnd = (dateKey) =>
      local.settings?.dayEnds?.[dateKey] ||
      local.settings?.defaultDayEnd ||
      DEFAULT_SETTINGS.defaultDayEnd;

    applyLocalData(local, localDayEnd);

    // App is ready to use right after LocalStorage is loaded
    setIsReady(true);

    // Step 2: Try to merge with Supabase in the background
    fetchRemoteData()
      .then((remote) => {
        if (!remote) return; // Supabase not configured or failed — no problem
        // Only apply remote data if it is strictly newer than what we loaded locally
        if (isNewer(remote.updatedAt, local.updatedAt)) {
          applyRemoteData(remote);
        }
        setLoadError(null);
      })
      .catch((err) => {
        // Non-critical — app is already running from LocalStorage
        console.warn("[PlannerProvider] Background Supabase fetch failed:", err.message);
        setLoadError(err.message);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount only

  // ── Realtime subscription for cross-device sync ───────────────────────────
  useEffect(() => {
    if (!isReady) return undefined;
    return subscribePlannerData((remote) => {
      // Only apply if the incoming data is newer than what we have locally.
      // dataRef.current.savedAt reflects the most recent local save timestamp.
      const localAt = dataRef.current.savedAt;
      if (!localAt || isNewer(remote.updatedAt, localAt)) {
        applyRemoteData(remote);
      }
    });
  }, [isReady, applyRemoteData]);

  // ── Persist every state change to LocalStorage immediately ────────────────
  // This runs synchronously after every state update so data is never lost.
  useEffect(() => {
    if (!isReady) return;

    const snapshot = dataRef.current;
    persistLocally(snapshot);
  }, [tasks, milestones, libraryTasks, settings, theme, isReady]);

  // ── Push to Supabase in the background (debounced) ────────────────────────
  useEffect(() => {
    if (!isReady) return;

    // Skip echo: if this state change came from a remote update, don't push it back
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    const snapshot = dataRef.current;
    scheduleSave({
      ...snapshot,
      library: snapshot.libraryTasks,
    }).then((updatedAt) => {
      if (updatedAt) setSavedAt(updatedAt);
    });
  }, [tasks, milestones, libraryTasks, settings, theme, isReady]);

  // ── Reconnect flush ───────────────────────────────────────────────────────
  useEffect(() => {
    return initOnlineSync(() => {
      const d = dataRef.current;
      return { ...d, library: d.libraryTasks };
    });
  }, []);

  // ── Theme DOM class ───────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // ── Periodic task window refresh ──────────────────────────────────────────
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTasks((current) => {
        const now = new Date();
        const refreshed = current.map((task) =>
          refreshExpiredTaskWindows(task, now, getDayEnd),
        );
        const next = removeStaleIncompleteTasks(refreshed, getDayEnd, now);
        return next.length !== current.length ||
          next.some((task, index) => task !== current[index])
          ? next
          : current;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [getDayEnd]);

  // ─── Action callbacks ──────────────────────────────────────────────────────

  const addTask = useCallback(
    (values) => {
      const task = createTask(values, getDayEnd);
      setTasks((current) => [task, ...current]);
      return task;
    },
    [getDayEnd],
  );

  const editTask = useCallback(
    (id, values) => {
      setTasks((current) =>
        current.map((task) =>
          task.id === id ? updateTaskValues(task, values, getDayEnd) : task,
        ),
      );
    },
    [getDayEnd],
  );

  const deleteTask = useCallback((id) => {
    let deleted = null;
    setTasks((current) => {
      deleted = current.find((task) => task.id === id) || null;
      return current.filter((task) => task.id !== id);
    });
    return deleted;
  }, []);

  const restoreTask = useCallback((task) => {
    if (task) setTasks((current) => [task, ...current]);
  }, []);

  const reorderTasks = useCallback((draggedId, targetId) => {
    if (!draggedId || draggedId === targetId) return;
    setTasks((current) => {
      const result = [...current];
      const sourceIndex = result.findIndex((task) => task.id === draggedId);
      const targetIndex = result.findIndex((task) => task.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      const [moved] = result.splice(sourceIndex, 1);
      result.splice(targetIndex, 0, moved);
      return result;
    });
  }, []);

  const addMilestone = useCallback((values) => {
    const milestone = normalizeMilestone(values);
    if ((!milestone.taskId && !milestone.libraryTaskId) || !milestone.target) return null;
    setMilestones((current) => [milestone, ...current]);
    return milestone;
  }, []);

  const updateMilestone = useCallback((id, updates) => {
    setMilestones((current) =>
      current
        .map((milestone) =>
          milestone.id === id
            ? normalizeMilestone({ ...milestone, ...updates })
            : milestone,
        )
        .filter(
          (milestone) =>
            (milestone.taskId || milestone.libraryTaskId) && milestone.target,
        ),
    );
  }, []);

  const deleteMilestone = useCallback((id) => {
    setMilestones((current) => current.filter((milestone) => milestone.id !== id));
  }, []);

  const toggleMilestone = useCallback((id) => {
    setMilestones((current) =>
      current.map((milestone) =>
        milestone.id === id
          ? { ...milestone, completed: !milestone.completed }
          : milestone,
      ),
    );
  }, []);

  const addLibraryTask = useCallback((title) => {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) return null;
    let result = null;
    setLibraryTasks((current) => {
      const existing = current.find(
        (task) => task.title.toLowerCase() === cleanTitle.toLowerCase() && task.active,
      );
      if (existing) {
        result = existing;
        return current;
      }
      const task = normalizeLibraryTask({ title: cleanTitle });
      result = task;
      return [task, ...current];
    });
    return result;
  }, []);

  const setDayEnd = useCallback((dateKey, dayEndTime) => {
    setSettings((current) => ({
      ...current,
      dayEnds: {
        ...current.dayEnds,
        [dateKey]: dayEndTime || current.defaultDayEnd,
      },
    }));
  }, []);

  const isDayCompleted = useCallback(
    (dateKey) => Boolean(settings.completedDays[dateKey]),
    [settings.completedDays],
  );

  const completeDay = useCallback((dateKey) => {
    setSettings((current) => ({
      ...current,
      completedDays: {
        ...current.completedDays,
        [dateKey]: {
          completedAt: new Date().toISOString(),
          dayEnd: current.dayEnds[dateKey] || current.defaultDayEnd,
        },
      },
    }));
  }, []);

  const reopenDay = useCallback((dateKey) => {
    setSettings((current) => {
      const nextCompletedDays = { ...current.completedDays };
      delete nextCompletedDays[dateKey];
      return { ...current, completedDays: nextCompletedDays };
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }, []);

  /**
   * Reset planner:
   * 1. Persist EMPTY_PLANNER to LocalStorage first (so refresh shows empty, not old data)
   * 2. Set React state to empty
   * 3. Push to Supabase in the background
   */
  const resetPlanner = useCallback(async () => {
    // Clear localStorage immediately so a refresh shows empty state
    await resetPlannerData();

    // Then clear React state (this triggers the cloud-sync effect,
    // but persistLocally will write empty data which is correct)
    isRemoteUpdateRef.current = true; // Prevent echo-push of the empty state
    setTasks([]);
    setMilestones([]);
    setLibraryTasks([]);
    setSettings(DEFAULT_SETTINGS);
    setTheme("dark");
    setSavedAt(new Date().toISOString());
  }, []);

  // ─── Context value ─────────────────────────────────────────────────────────

  const value = useMemo(
    () => ({
      tasks,
      milestones,
      libraryTasks,
      settings,
      theme,
      savedAt,
      isReady,
      loadError,
      getDayEnd,
      addTask,
      editTask,
      deleteTask,
      restoreTask,
      reorderTasks,
      addMilestone,
      updateMilestone,
      deleteMilestone,
      toggleMilestone,
      addLibraryTask,
      setDayEnd,
      isDayCompleted,
      completeDay,
      reopenDay,
      toggleTheme,
      resetPlanner,
    }),
    [
      tasks,
      milestones,
      libraryTasks,
      settings,
      theme,
      savedAt,
      isReady,
      loadError,
      getDayEnd,
      addTask,
      editTask,
      deleteTask,
      restoreTask,
      reorderTasks,
      addMilestone,
      updateMilestone,
      deleteMilestone,
      toggleMilestone,
      addLibraryTask,
      setDayEnd,
      isDayCompleted,
      completeDay,
      reopenDay,
      toggleTheme,
      resetPlanner,
    ],
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlannerContext() {
  const ctx = useContext(PlannerContext);
  if (!ctx) {
    throw new Error("usePlannerContext must be used within a PlannerProvider");
  }
  return ctx;
}

export { EMPTY_PLANNER };

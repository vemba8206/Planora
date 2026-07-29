import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  EMPTY_PLANNER,
  fetchPlannerData,
  flushSave,
  initOnlineSync,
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

export function PlannerProvider({ children }) {
  const [tasks, setTasks] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [libraryTasks, setLibraryTasks] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState("dark");
  const [savedAt, setSavedAt] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const isRemoteUpdateRef = useRef(false);
  const dataRef = useRef({ tasks, milestones, libraryTasks, settings, theme });

  const getDayEnd = useCallback(
    (dateKey) => settings.dayEnds[dateKey] || settings.defaultDayEnd,
    [settings],
  );

  dataRef.current = { tasks, milestones, libraryTasks, settings, theme };

  function applyRemoteData(data) {
    isRemoteUpdateRef.current = true;
    const dayEnd = (dateKey) =>
      data.settings.dayEnds[dateKey] || data.settings.defaultDayEnd || DEFAULT_SETTINGS.defaultDayEnd;
    setTasks(removeStaleIncompleteTasks(normalizeTasks(data.tasks, dayEnd), dayEnd));
    setMilestones(
      data.milestones
        .map(normalizeMilestone)
        .filter((m) => (m.taskId || m.libraryTaskId) && m.target),
    );
    setLibraryTasks(data.library.map(normalizeLibraryTask).filter((t) => t.title));
    setSettings(normalizeSettings(data.settings));
    setTheme(data.theme === "light" ? "light" : "dark");
    if (data.updatedAt) setSavedAt(data.updatedAt);
  }

  // Initial fetch from Supabase on page load.
  useEffect(() => {
    let cancelled = false;

    fetchPlannerData()
      .then((data) => {
        if (cancelled) return;
        applyRemoteData(data);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn("[PlannerProvider] Initial load failed:", err.message);
        setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setIsReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Realtime subscription for cross-device sync.
  useEffect(() => {
    if (!isReady) return undefined;
    return subscribePlannerData(applyRemoteData);
  }, [isReady]);

  // Push local changes to Supabase (skip echoes from realtime).
  useEffect(() => {
    if (!isReady) return;
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    const snapshot = dataRef.current;
    scheduleSave(snapshot).then((updatedAt) => {
      if (updatedAt) setSavedAt(updatedAt);
    });
  }, [tasks, milestones, libraryTasks, settings, theme, isReady]);

  // Reconnect flush.
  useEffect(() => initOnlineSync(() => dataRef.current), []);

  // Theme DOM class.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Periodic task window refresh.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTasks((current) => {
        const now = new Date();
        const refreshed = current.map((task) => refreshExpiredTaskWindows(task, now, getDayEnd));
        const next = removeStaleIncompleteTasks(refreshed, getDayEnd, now);
        return next.length !== current.length || next.some((task, index) => task !== current[index])
          ? next
          : current;
      });
    }, 60000);
    return () => window.clearInterval(timer);
  }, [getDayEnd]);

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
        current.map((task) => (task.id === id ? updateTaskValues(task, values, getDayEnd) : task)),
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
          milestone.id === id ? normalizeMilestone({ ...milestone, ...updates }) : milestone,
        )
        .filter((milestone) => (milestone.taskId || milestone.libraryTaskId) && milestone.target),
    );
  }, []);

  const deleteMilestone = useCallback((id) => {
    setMilestones((current) => current.filter((milestone) => milestone.id !== id));
  }, []);

  const toggleMilestone = useCallback((id) => {
    setMilestones((current) =>
      current.map((milestone) =>
        milestone.id === id ? { ...milestone, completed: !milestone.completed } : milestone,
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

  const resetPlanner = useCallback(async () => {
    setTasks([]);
    setMilestones([]);
    setLibraryTasks([]);
    setSettings(DEFAULT_SETTINGS);
    await resetPlannerData();
    setSavedAt(new Date().toISOString());
  }, []);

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

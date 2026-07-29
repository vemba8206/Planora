import { useEffect, useRef, useState } from "react";
import {
  createTask,
  refreshExpiredTaskWindows,
  removeStaleIncompleteTasks,
  updateTaskValues,
} from "../utils/tasks";
import {
  BACKUP_KEY,
  flushCloudSync,
  hydrateFromCloud,
  initOnlineSync,
  SAVED_AT_KEY,
  scheduleCloudSync,
  TASKS_KEY,
} from "../services/taskSync";
import { isSupabaseConfigured } from "../lib/supabase";

function parseTasks(value, getDayEnd = null) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((task) => createTask(task, getDayEnd)) : null;
  } catch {
    return null;
  }
}

function loadTasks(getDayEnd = null) {
  const tasks = parseTasks(localStorage.getItem(TASKS_KEY), getDayEnd);
  if (tasks) return tasks;
  const backup = parseTasks(localStorage.getItem(BACKUP_KEY), getDayEnd);
  return backup || [];
}

function persistTasks(tasks, syncToCloud = true) {
  const existing = localStorage.getItem(TASKS_KEY);
  if (parseTasks(existing)) localStorage.setItem(BACKUP_KEY, existing);
  localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  localStorage.setItem(SAVED_AT_KEY, new Date().toISOString());
  // Cloud sync is async; LocalStorage remains the immediate source of truth.
  if (syncToCloud) scheduleCloudSync(tasks);
}

export function useTasks(getDayEnd = null) {
  const [tasks, setTasks] = useState(() => removeStaleIncompleteTasks(loadTasks(getDayEnd), getDayEnd));
  const [savedAt, setSavedAt] = useState(() => localStorage.getItem(SAVED_AT_KEY));
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const cloudReadyRef = useRef(!isSupabaseConfigured());

  // Startup: merge cached tasks with Supabase snapshot when online.
  useEffect(() => {
    if (!isSupabaseConfigured()) return undefined;

    let cancelled = false;

    hydrateFromCloud(tasksRef.current, localStorage.getItem(SAVED_AT_KEY))
      .then(({ tasks: merged, pushLocal }) => {
        if (cancelled) return;
        const next = removeStaleIncompleteTasks(merged, getDayEnd);
        setTasks((current) => {
          if (JSON.stringify(current) === JSON.stringify(next)) return current;
          return next;
        });
        if (pushLocal) flushCloudSync(next);
      })
      .finally(() => {
        if (!cancelled) cloudReadyRef.current = true;
      });

    return () => {
      cancelled = true;
    };
  }, [getDayEnd]);

  // Flush pending changes when connectivity returns.
  useEffect(() => initOnlineSync(() => tasksRef.current), []);

  useEffect(() => {
    persistTasks(tasks, cloudReadyRef.current);
    setSavedAt(new Date().toISOString());
  }, [tasks]);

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

  function addTask(values) {
    const task = createTask(values, getDayEnd);
    setTasks((current) => [task, ...current]);
    return task;
  }

  function editTask(id, values) {
    setTasks((current) =>
      current.map((task) => (task.id === id ? updateTaskValues(task, values, getDayEnd) : task)),
    );
  }

  function deleteTask(id) {
    const deleted = tasks.find((task) => task.id === id);
    setTasks((current) => current.filter((task) => task.id !== id));
    return deleted;
  }

  function restoreTask(task) {
    if (task) setTasks((current) => [task, ...current]);
  }

  function reorderTasks(draggedId, targetId) {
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
  }

  return { tasks, savedAt, addTask, editTask, deleteTask, restoreTask, reorderTasks };
}

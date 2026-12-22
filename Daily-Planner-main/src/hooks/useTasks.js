import { usePlannerContext } from "../context/PlannerContext";

export function useTasks() {
  const {
    tasks,
    savedAt,
    addTask,
    editTask,
    deleteTask,
    restoreTask,
    reorderTasks,
  } = usePlannerContext();

  return { tasks, savedAt, addTask, editTask, deleteTask, restoreTask, reorderTasks };
}

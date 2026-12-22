import { usePlannerContext } from "../context/PlannerContext";

export function useTaskLibrary() {
  const { libraryTasks, addLibraryTask } = usePlannerContext();

  return { libraryTasks, addLibraryTask };
}

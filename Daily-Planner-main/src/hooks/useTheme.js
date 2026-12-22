import { usePlannerContext } from "../context/PlannerContext";

export function useTheme() {
  const { theme, toggleTheme } = usePlannerContext();

  return { theme, toggleTheme };
}

import { usePlannerContext } from "../context/PlannerContext";

export function usePlannerSettings() {
  const { settings, getDayEnd, setDayEnd, isDayCompleted, completeDay, reopenDay } =
    usePlannerContext();

  return { settings, getDayEnd, setDayEnd, isDayCompleted, completeDay, reopenDay };
}

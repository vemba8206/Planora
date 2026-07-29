import { usePlannerContext } from "../context/PlannerContext";

export function useTaskMilestones() {
  const { milestones, addMilestone, updateMilestone, deleteMilestone, toggleMilestone } =
    usePlannerContext();

  return { milestones, addMilestone, updateMilestone, deleteMilestone, toggleMilestone };
}

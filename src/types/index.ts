export type Theme = "light" | "dark";

export type RecordCategory = "planner" | "dsa" | "academic" | "project";

export type PriorityLevel = "low" | "medium" | "high";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type DifficultyLevel = "Easy" | "Medium" | "Hard";

export interface PlanRecord {
  id: string;
  category: RecordCategory;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  durationMinutes?: number;
  status: "pending" | "completed";
  priority: PriorityLevel;
  isFixed?: boolean;
  isLocked?: boolean;
  sourceTimetableId?: string;
  aiBatchId?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  // DSA-specific
  problemsCount?: number;
  problemNames?: string[];
  topics?: string[];
  difficulty?: DifficultyLevel;
  // Academic-specific
  subject?: string;
  topic?: string;
  completedUnit?: string;
  // Project-specific
  projectName?: string;
  milestone?: string;
  deadline?: string;
}

export interface TimetableSlot {
  id: string;
  className: string;
  code?: string;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  location?: string;
  instructor?: string;
}

export interface TimetableException {
  id: string;
  date: string; // YYYY-MM-DD
  slotId?: string; // omitted if whole day holiday
  type: "holiday" | "cancelled";
  note?: string;
}

export interface AcademicSubject {
  id: string;
  name: string;
  code?: string;
  notes?: string;
  createdAt: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  completed: boolean;
  dueDate?: string;
}

export interface StudyProject {
  id: string;
  name: string;
  description?: string;
  deadline?: string;
  milestones: ProjectMilestone[];
  createdAt: string;
}

export interface MealEntry {
  id: string;
  date: string;
  mealType: MealType;
  foodItems: string;
  quantity?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  isEstimated: boolean;
  note?: string;
  aiBatchId?: string;
  createdAt: string;
}

export interface WalkingEntry {
  id: string;
  date: string;
  steps?: number;
  distanceKm?: number;
  durationMinutes?: number;
  estimatedCalories?: number;
  note?: string;
  aiBatchId?: string;
  createdAt: string;
}

export interface WorkoutExercise {
  name: string;
  sets?: number;
  reps?: number;
  weight?: number;
  unit?: string;
}

export interface WorkoutEntry {
  id: string;
  date: string;
  name: string;
  category: string;
  exercises: WorkoutExercise[];
  durationMinutes?: number;
  cardio?: string;
  estimatedCalories?: number;
  notes?: string;
  aiBatchId?: string;
  createdAt: string;
}

export interface UserPreference {
  id: string;
  key: string;
  value: string;
  createdAt: string;
}

export interface ProposedPlanBlock {
  title: string;
  category: RecordCategory | "workout";
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  isFixed?: boolean;
  description?: string;
}

export interface ProposedPlan {
  date: string;
  summary: string;
  blocks: ProposedPlanBlock[];
  conflicts?: string[];
  confirmed?: boolean;
}

export interface HealthSuggestionItem {
  label: string;
  details: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  durationMinutes?: number;
  logged?: boolean;
}

export interface HealthSuggestion {
  title: string;
  kind: "workout" | "meal" | "activity";
  summary: string;
  items: HealthSuggestionItem[];
}

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "pending" | "done" | "error";
  createdAt: string;
  aiBatchId?: string;
  appliedSummaries?: string[];
  proposedPlan?: ProposedPlan | null;
  healthSuggestion?: HealthSuggestion | null;
  clarifications?: string[];
  modelUsed?: string;
}

export interface PlannerSettings {
  theme: Theme;
  timezone: string;
  calorieGoal: number;
  defaultDayEnd: string;
  completedDays: Record<string, { completedAt: string }>;
}

export interface DayHistorySummary {
  date: string;
  planned: PlanRecord[];
  completed: PlanRecord[];
  unfinished: PlanRecord[];
  dsa: PlanRecord[];
  academic: PlanRecord[];
  project: PlanRecord[];
  meals: MealEntry[];
  walking: WalkingEntry[];
  workouts: WorkoutEntry[];
}

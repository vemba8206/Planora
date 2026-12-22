import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  AcademicSubject,
  AIMessage,
  DayHistorySummary,
  MealEntry,
  PlannerSettings,
  PlanRecord,
  ProposedPlanBlock,
  RecordCategory,
  StudyProject,
  Theme,
  TimetableException,
  TimetableSlot,
  UserPreference,
  WalkingEntry,
  WorkoutEntry,
} from "../types";
import { DEFAULT_TIMEZONE, getWeekdayIndex, nowInTimezone } from "../utils/date.ts";
import { getSupabase, isSupabaseConfigured } from "../lib/supabase.ts";

const STORAGE_KEYS = {
  tasks: "planora.v3.tasks",
  timetable: "planora.v3.timetable",
  exceptions: "planora.v3.exceptions",
  subjects: "planora.v3.subjects",
  projects: "planora.v3.projects",
  meals: "planora.v3.meals",
  walking: "planora.v3.walking",
  workouts: "planora.v3.workouts",
  preferences: "planora.v3.preferences",
  settings: "planora.v3.settings",
  messages: "planora.v3.messages",
};

const WORKSPACE_ID = import.meta.env.VITE_PLANNER_WORKSPACE_ID || "default";

const DEFAULT_SETTINGS: PlannerSettings = {
  theme: "light",
  timezone: DEFAULT_TIMEZONE,
  calorieGoal: 2200,
  defaultDayEnd: "04:00",
  completedDays: {},
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Always return an array — corrupted localStorage objects caused "X is not iterable". */
function readArrayLS<T>(key: string): T[] {
  const value = readLS<unknown>(key, []);
  return Array.isArray(value) ? (value as T[]) : [];
}

function writeLS<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota / restricted storage
  }
}

function normalizeMessages(raw: unknown): AIMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
    .map((m) => ({
      id: String(m.id || crypto.randomUUID()),
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content ?? m.text ?? ""),
      status:
        m.status === "pending" || m.status === "error" || m.status === "done"
          ? m.status
          : "done",
      createdAt: String(m.createdAt || m.timestamp || nowIso()),
      aiBatchId: typeof m.aiBatchId === "string" ? m.aiBatchId : undefined,
      appliedSummaries: Array.isArray(m.appliedSummaries)
        ? (m.appliedSummaries as string[])
        : [],
      proposedPlan: (m.proposedPlan as AIMessage["proposedPlan"]) || null,
      healthSuggestion: (m.healthSuggestion as AIMessage["healthSuggestion"]) || null,
      clarifications: Array.isArray(m.clarifications) ? (m.clarifications as string[]) : [],
      modelUsed: typeof m.modelUsed === "string" ? m.modelUsed : undefined,
    }));
}

function nowIso() {
  return new Date().toISOString();
}

export interface AIActionItem {
  type: string;
  id?: string;
  data?: Record<string, any>;
}

interface PlanoraContextValue {
  isReady: boolean;
  tasks: PlanRecord[];
  timetableSlots: TimetableSlot[];
  timetableExceptions: TimetableException[];
  subjects: AcademicSubject[];
  projects: StudyProject[];
  meals: MealEntry[];
  walking: WalkingEntry[];
  workouts: WorkoutEntry[];
  preferences: UserPreference[];
  settings: PlannerSettings;
  messages: AIMessage[];
  todayKey: string;

  // Theme
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
  updateSettings: (patch: Partial<PlannerSettings>) => void;

  // Tasks / Records
  addTask: (values: Partial<PlanRecord>) => PlanRecord;
  editTask: (id: string, values: Partial<PlanRecord>) => void;
  deleteTask: (id: string) => PlanRecord | null;
  restoreTask: (task: PlanRecord) => void;
  toggleTaskComplete: (id: string) => void;

  // Timetable
  setTimetableSlotsBulk: (slots: Omit<TimetableSlot, "id">[], replaceExisting?: boolean) => void;
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => TimetableSlot;
  updateTimetableSlot: (id: string, patch: Partial<TimetableSlot>) => void;
  deleteTimetableSlot: (id: string) => void;
  addTimetableException: (ex: Omit<TimetableException, "id">) => void;
  removeTimetableException: (id: string) => void;
  getEffectiveScheduleForDate: (dateKey: string) => PlanRecord[];

  // Subjects & Projects
  addSubject: (values: Omit<AcademicSubject, "id" | "createdAt">) => AcademicSubject;
  updateSubject: (id: string, patch: Partial<AcademicSubject>) => void;
  deleteSubject: (id: string) => void;
  addProject: (values: Omit<StudyProject, "id" | "createdAt">) => StudyProject;
  updateProject: (id: string, patch: Partial<StudyProject>) => void;
  deleteProject: (id: string) => void;

  // Health
  addMeal: (values: Partial<MealEntry>) => MealEntry;
  editMeal: (id: string, patch: Partial<MealEntry>) => void;
  deleteMeal: (id: string) => void;
  addWalking: (values: Partial<WalkingEntry>) => WalkingEntry;
  editWalking: (id: string, patch: Partial<WalkingEntry>) => void;
  deleteWalking: (id: string) => void;
  addWorkout: (values: Partial<WorkoutEntry>) => WorkoutEntry;
  editWorkout: (id: string, patch: Partial<WorkoutEntry>) => void;
  deleteWorkout: (id: string) => void;

  // Preferences / Memory
  addPreference: (key: string, value: string) => UserPreference;
  deletePreference: (id: string) => void;

  // AI pipeline helpers
  setMessages: React.Dispatch<React.SetStateAction<AIMessage[]>>;
  executeAIActions: (actions: AIActionItem[], aiBatchId: string, fallbackDate: string) => string[];
  undoAIBatch: (aiBatchId: string) => number;
  confirmProposedPlan: (blocks: ProposedPlanBlock[], dateKey: string, aiBatchId?: string) => number;
  buildAIContext: (targetDateKey: string) => Record<string, any>;

  // Day completion & History
  isDayCompleted: (dateKey: string) => boolean;
  completeDay: (dateKey: string) => void;
  reopenDay: (dateKey: string) => void;
  getHistoryForDate: (dateKey: string) => DayHistorySummary;
  clearAllData: () => Promise<boolean>;
}

const PlanoraContext = createContext<PlanoraContextValue | null>(null);

export function PlanoraProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<PlanRecord[]>(() => readArrayLS(STORAGE_KEYS.tasks));
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>(() =>
    readArrayLS(STORAGE_KEYS.timetable)
  );
  const [timetableExceptions, setTimetableExceptions] = useState<TimetableException[]>(() =>
    readArrayLS(STORAGE_KEYS.exceptions)
  );
  const [subjects, setSubjects] = useState<AcademicSubject[]>(() =>
    readArrayLS(STORAGE_KEYS.subjects)
  );
  const [projects, setProjects] = useState<StudyProject[]>(() =>
    readArrayLS(STORAGE_KEYS.projects)
  );
  const [meals, setMeals] = useState<MealEntry[]>(() => readArrayLS(STORAGE_KEYS.meals));
  const [walking, setWalking] = useState<WalkingEntry[]>(() => readArrayLS(STORAGE_KEYS.walking));
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>(() =>
    readArrayLS(STORAGE_KEYS.workouts)
  );
  const [preferences, setPreferences] = useState<UserPreference[]>(() =>
    readArrayLS(STORAGE_KEYS.preferences)
  );
  const [settings, setSettings] = useState<PlannerSettings>(() => {
    const raw = readLS<Partial<PlannerSettings>>(STORAGE_KEYS.settings, {});
    const merged = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === "object" ? raw : {}) };
    return {
      ...merged,
      theme: merged.theme === "dark" ? "dark" : "light",
      timezone: merged.timezone || DEFAULT_TIMEZONE,
      calorieGoal: Number(merged.calorieGoal) || DEFAULT_SETTINGS.calorieGoal,
      completedDays:
        merged.completedDays && typeof merged.completedDays === "object"
          ? merged.completedDays
          : {},
    };
  });
  const [messages, setMessages] = useState<AIMessage[]>(() => {
    // Migrate legacy conversation key from pre-PlanoraContext memory hook
    const legacy = readLS<unknown>("planora.memory.conversation.v1", null);
    const current = readLS<unknown>(STORAGE_KEYS.messages, null);
    const source = current ?? legacy ?? [];
    const normalized = normalizeMessages(source);
    if (legacy !== null) {
      try {
        localStorage.removeItem("planora.memory.conversation.v1");
      } catch {
        // ignore
      }
    }
    return normalized;
  });
  const [isReady] = useState(true);

  const todayKey = nowInTimezone(settings.timezone).dateKey;

  // Immediate LocalStorage persistence on every state update
  useEffect(() => {
    writeLS(STORAGE_KEYS.tasks, tasks);
  }, [tasks]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.timetable, timetableSlots);
  }, [timetableSlots]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.exceptions, timetableExceptions);
  }, [timetableExceptions]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.subjects, subjects);
  }, [subjects]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.projects, projects);
  }, [projects]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.meals, meals);
  }, [meals]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.walking, walking);
  }, [walking]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.workouts, workouts);
  }, [workouts]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.preferences, preferences);
  }, [preferences]);
  useEffect(() => {
    writeLS(STORAGE_KEYS.settings, settings);
  }, [settings]);
  useEffect(() => {
    const safe = Array.isArray(messages) ? messages : [];
    writeLS(STORAGE_KEYS.messages, safe.slice(-40));
  }, [messages]);

  // Apply theme class to <html> without resetting scroll or state
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(settings.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", settings.theme === "dark" ? "#0A0A0D" : "#F8F7F1");
    }
  }, [settings.theme]);

  // Optional background Supabase sync (non-blocking)
  const syncTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      try {
        const supabase = getSupabase();
        if (!supabase) return;
        await supabase.from("planner_data").upsert(
          {
            workspace_id: WORKSPACE_ID,
            tasks,
            milestones: projects,
            library: subjects,
            settings: {
              ...settings,
              timetableSlots,
              timetableExceptions,
              meals,
              walking,
              workouts,
              preferences,
            },
            theme: settings.theme,
            updated_at: nowIso(),
          },
          { onConflict: "workspace_id" }
        );
      } catch {
        // Silent background fallback; LocalStorage remains authoritative
      }
    }, 1200);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [tasks, timetableSlots, timetableExceptions, subjects, projects, meals, walking, workouts, preferences, settings]);

  const toggleTheme = useCallback(() => {
    setSettings((curr) => ({ ...curr, theme: curr.theme === "light" ? "dark" : "light" }));
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setSettings((curr) => ({ ...curr, theme: t }));
  }, []);

  const updateSettings = useCallback((patch: Partial<PlannerSettings>) => {
    setSettings((curr) => ({ ...curr, ...patch }));
  }, []);

  // ---- Task CRUD ----
  const addTask = useCallback(
    (values: Partial<PlanRecord>): PlanRecord => {
      const stamp = nowIso();
      const status = values.status === "completed" ? "completed" : "pending";
      const task: PlanRecord = {
        id: values.id || crypto.randomUUID(),
        category: (values.category || "planner") as RecordCategory,
        title: String(values.title || "").trim() || "Untitled",
        description: values.description ? String(values.description).trim() : "",
        date: values.date || todayKey,
        startTime: values.startTime || "",
        endTime: values.endTime || "",
        durationMinutes: Number(values.durationMinutes) || 0,
        status,
        priority: values.priority || "medium",
        isFixed: Boolean(values.isFixed),
        isLocked: Boolean(values.isLocked ?? values.isFixed),
        sourceTimetableId: values.sourceTimetableId,
        aiBatchId: values.aiBatchId,
        createdAt: values.createdAt || stamp,
        updatedAt: stamp,
        completedAt: status === "completed" ? values.completedAt || stamp : null,
        ...(values.problemsCount !== undefined && { problemsCount: Number(values.problemsCount) }),
        ...(values.problemNames !== undefined && { problemNames: values.problemNames }),
        ...(values.topics !== undefined && { topics: values.topics }),
        ...(values.difficulty !== undefined && { difficulty: values.difficulty }),
        ...(values.subject !== undefined && { subject: values.subject }),
        ...(values.topic !== undefined && { topic: values.topic }),
        ...(values.completedUnit !== undefined && { completedUnit: values.completedUnit }),
        ...(values.projectName !== undefined && { projectName: values.projectName }),
        ...(values.milestone !== undefined && { milestone: values.milestone }),
        ...(values.deadline !== undefined && { deadline: values.deadline }),
      };
      setTasks((prev) => [task, ...prev]);
      return task;
    },
    [todayKey]
  );

  const editTask = useCallback((id: string, values: Partial<PlanRecord>) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = values.status ?? t.status;
        return {
          ...t,
          ...values,
          completedAt:
            nextStatus === "completed" ? t.completedAt || nowIso() : null,
          updatedAt: nowIso(),
        };
      })
    );
  }, []);

  const deleteTask = useCallback((id: string): PlanRecord | null => {
    let removed: PlanRecord | null = null;
    setTasks((prev) => {
      removed = prev.find((t) => t.id === id) || null;
      return prev.filter((t) => t.id !== id);
    });
    return removed;
  }, []);

  const restoreTask = useCallback((task: PlanRecord) => {
    setTasks((prev) => [task, ...prev]);
  }, []);

  const toggleTaskComplete = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = t.status === "completed" ? "pending" : "completed";
        return {
          ...t,
          status: nextStatus,
          completedAt: nextStatus === "completed" ? nowIso() : null,
          updatedAt: nowIso(),
        };
      })
    );
  }, []);

  // ---- Timetable CRUD ----
  const setTimetableSlotsBulk = useCallback(
    (slots: Omit<TimetableSlot, "id">[], replaceExisting = false) => {
      const normalized = slots.map((s) => ({
        ...s,
        id: crypto.randomUUID(),
        dayOfWeek: Number(s.dayOfWeek),
      }));
      setTimetableSlots((prev) => (replaceExisting ? normalized : [...prev, ...normalized]));
    },
    []
  );

  const addTimetableSlot = useCallback((slot: Omit<TimetableSlot, "id">): TimetableSlot => {
    const item: TimetableSlot = { ...slot, id: crypto.randomUUID() };
    setTimetableSlots((prev) => [...prev, item]);
    return item;
  }, []);

  const updateTimetableSlot = useCallback((id: string, patch: Partial<TimetableSlot>) => {
    setTimetableSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const deleteTimetableSlot = useCallback((id: string) => {
    setTimetableSlots((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const addTimetableException = useCallback((ex: Omit<TimetableException, "id">) => {
    setTimetableExceptions((prev) => [...prev, { ...ex, id: crypto.randomUUID() }]);
  }, []);

  const removeTimetableException = useCallback((id: string) => {
    setTimetableExceptions((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const getEffectiveScheduleForDate = useCallback(
    (dateKey: string): PlanRecord[] => {
      const dateTasks = tasks.filter((t) => t.date === dateKey);
      const isHoliday = timetableExceptions.some(
        (ex) => ex.date === dateKey && ex.type === "holiday"
      );
      if (isHoliday) {
        return dateTasks.sort((a, b) =>
          (a.startTime || "99:99").localeCompare(b.startTime || "99:99")
        );
      }

      const weekday = getWeekdayIndex(dateKey);
      const cancelledSlotIds = new Set(
        timetableExceptions
          .filter((ex) => ex.date === dateKey && ex.type === "cancelled" && ex.slotId)
          .map((ex) => ex.slotId!)
      );

      // Avoid duplicating if a materialized task already references sourceTimetableId on this date
      const materializedIds = new Set(
        dateTasks.map((t) => t.sourceTimetableId).filter(Boolean) as string[]
      );

      const classRecords: PlanRecord[] = timetableSlots
        .filter((slot) => slot.dayOfWeek === weekday && !cancelledSlotIds.has(slot.id) && !materializedIds.has(slot.id))
        .map((slot) => ({
          id: `tt_${slot.id}_${dateKey}`,
          category: "planner" as RecordCategory,
          title: slot.code ? `${slot.code}: ${slot.className}` : slot.className,
          description: [slot.location, slot.instructor].filter(Boolean).join(" • "),
          date: dateKey,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: "pending",
          priority: "high",
          isFixed: true,
          isLocked: true,
          sourceTimetableId: slot.id,
          createdAt: "",
          updatedAt: "",
        }));

      return [...classRecords, ...dateTasks].sort((a, b) =>
        (a.startTime || "99:99").localeCompare(b.startTime || "99:99")
      );
    },
    [tasks, timetableSlots, timetableExceptions]
  );

  // ---- Subjects & Projects ----
  const addSubject = useCallback((values: Omit<AcademicSubject, "id" | "createdAt">) => {
    const item: AcademicSubject = { ...values, id: crypto.randomUUID(), createdAt: nowIso() };
    setSubjects((prev) => [item, ...prev]);
    return item;
  }, []);

  const updateSubject = useCallback((id: string, patch: Partial<AcademicSubject>) => {
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const deleteSubject = useCallback((id: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const addProject = useCallback((values: Omit<StudyProject, "id" | "createdAt">) => {
    const item: StudyProject = { ...values, id: crypto.randomUUID(), createdAt: nowIso() };
    setProjects((prev) => [item, ...prev]);
    return item;
  }, []);

  const updateProject = useCallback((id: string, patch: Partial<StudyProject>) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const deleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  // ---- Health CRUD ----
  const addMeal = useCallback(
    (values: Partial<MealEntry>): MealEntry => {
      const meal: MealEntry = {
        id: values.id || crypto.randomUUID(),
        date: values.date || todayKey,
        mealType: values.mealType || "lunch",
        foodItems: String(values.foodItems || "").trim() || "Meal",
        quantity: values.quantity,
        calories: Number(values.calories) || 0,
        protein: Number(values.protein) || 0,
        carbs: Number(values.carbs) || 0,
        fat: Number(values.fat) || 0,
        isEstimated: values.isEstimated ?? true,
        note: values.note || "",
        aiBatchId: values.aiBatchId,
        createdAt: nowIso(),
      };
      setMeals((prev) => [meal, ...prev]);
      return meal;
    },
    [todayKey]
  );

  const editMeal = useCallback((id: string, patch: Partial<MealEntry>) => {
    setMeals((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  const deleteMeal = useCallback((id: string) => {
    setMeals((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const addWalking = useCallback(
    (values: Partial<WalkingEntry>): WalkingEntry => {
      const entry: WalkingEntry = {
        id: values.id || crypto.randomUUID(),
        date: values.date || todayKey,
        steps: values.steps !== undefined && values.steps !== null && values.steps !== ("" as any) ? Number(values.steps) : undefined,
        distanceKm:
          values.distanceKm !== undefined && values.distanceKm !== null && values.distanceKm !== ("" as any)
            ? Number(values.distanceKm)
            : undefined,
        durationMinutes:
          values.durationMinutes !== undefined && values.durationMinutes !== null && values.durationMinutes !== ("" as any)
            ? Number(values.durationMinutes)
            : undefined,
        estimatedCalories:
          values.estimatedCalories !== undefined && values.estimatedCalories !== null
            ? Number(values.estimatedCalories)
            : undefined,
        note: values.note || "",
        aiBatchId: values.aiBatchId,
        createdAt: nowIso(),
      };
      setWalking((prev) => [entry, ...prev]);
      return entry;
    },
    [todayKey]
  );

  const editWalking = useCallback((id: string, patch: Partial<WalkingEntry>) => {
    setWalking((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }, []);

  const deleteWalking = useCallback((id: string) => {
    setWalking((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const addWorkout = useCallback(
    (values: Partial<WorkoutEntry>): WorkoutEntry => {
      const w: WorkoutEntry = {
        id: values.id || crypto.randomUUID(),
        date: values.date || todayKey,
        name: String(values.name || "").trim() || "Workout",
        category: values.category || "Strength",
        exercises: Array.isArray(values.exercises) ? values.exercises : [],
        durationMinutes:
          values.durationMinutes !== undefined && values.durationMinutes !== null
            ? Number(values.durationMinutes)
            : undefined,
        cardio: values.cardio,
        estimatedCalories:
          values.estimatedCalories !== undefined && values.estimatedCalories !== null
            ? Number(values.estimatedCalories)
            : undefined,
        notes: values.notes || "",
        aiBatchId: values.aiBatchId,
        createdAt: nowIso(),
      };
      setWorkouts((prev) => [w, ...prev]);
      return w;
    },
    [todayKey]
  );

  const editWorkout = useCallback((id: string, patch: Partial<WorkoutEntry>) => {
    setWorkouts((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }, []);

  const deleteWorkout = useCallback((id: string) => {
    setWorkouts((prev) => prev.filter((w) => w.id !== id));
  }, []);

  // ---- Preferences / Memory ----
  const addPreference = useCallback((key: string, value: string): UserPreference => {
    const item: UserPreference = {
      id: crypto.randomUUID(),
      key: key.trim(),
      value: value.trim(),
      createdAt: nowIso(),
    };
    setPreferences((prev) => {
      const filtered = prev.filter((p) => p.key !== item.key);
      return [item, ...filtered];
    });
    return item;
  }, []);

  const deletePreference = useCallback((id: string) => {
    setPreferences((prev) => prev.filter((p) => p.id !== id));
  }, []);

  // ---- Execute AI Actions (validated, persistent, undoable) ----
  const executeAIActions = useCallback(
    (actions: AIActionItem[], aiBatchId: string, fallbackDate: string): string[] => {
      const summaries: string[] = [];
      if (!Array.isArray(actions)) return summaries;

      for (const act of actions) {
        const d = act.data || {};
        switch (act.type) {
          case "create_task": {
            const cat = (["planner", "dsa", "academic", "project"].includes(d.category)
              ? d.category
              : "planner") as RecordCategory;
            const created = addTask({
              category: cat,
              title: d.title || d.subject || d.projectName || "Activity",
              description: d.description || d.notes || "",
              date: d.date || fallbackDate,
              startTime: d.startTime || "",
              endTime: d.endTime || "",
              durationMinutes: Number(d.durationMinutes) || 0,
              status: d.status === "completed" ? "completed" : "pending",
              priority: d.priority || "medium",
              isFixed: Boolean(d.isFixed),
              isLocked: Boolean(d.isLocked ?? d.isFixed),
              aiBatchId,
              problemsCount: d.problemsCount,
              problemNames: Array.isArray(d.problemNames) ? d.problemNames : undefined,
              topics: Array.isArray(d.topics) ? d.topics : undefined,
              difficulty: d.difficulty,
              subject: d.subject,
              topic: d.topic,
              completedUnit: d.completedUnit,
              projectName: d.projectName,
              milestone: d.milestone,
              deadline: d.deadline,
            });
            // Auto-register subject or project if mentioned and not yet in list
            if (cat === "academic" && d.subject) {
              setSubjects((prev) =>
                prev.some((s) => s.name.toLowerCase() === String(d.subject).toLowerCase())
                  ? prev
                  : [{ id: crypto.randomUUID(), name: String(d.subject), createdAt: nowIso() }, ...prev]
              );
            }
            if (cat === "project" && d.projectName) {
              setProjects((prev) =>
                prev.some((p) => p.name.toLowerCase() === String(d.projectName).toLowerCase())
                  ? prev
                  : [
                      {
                        id: crypto.randomUUID(),
                        name: String(d.projectName),
                        milestones: [],
                        createdAt: nowIso(),
                      },
                      ...prev,
                    ]
              );
            }
            summaries.push(`${cat.toUpperCase()}: ${created.title}`);
            break;
          }
          case "update_task":
          case "reschedule_task": {
            if (act.id) {
              editTask(act.id, d);
              summaries.push(`Updated: ${d.title || act.id.slice(0, 6)}`);
            }
            break;
          }
          case "complete_task": {
            if (act.id) {
              editTask(act.id, { status: "completed" });
              summaries.push("Marked task complete");
            }
            break;
          }
          case "delete_task": {
            if (act.id) {
              deleteTask(act.id);
              summaries.push("Deleted task");
            }
            break;
          }
          case "create_meal": {
            const meal = addMeal({
              date: d.date || fallbackDate,
              mealType: d.mealType || "lunch",
              foodItems: d.foodItems || d.title || "Meal",
              quantity: d.quantity,
              calories: Number(d.calories) || 0,
              protein: Number(d.protein) || 0,
              carbs: Number(d.carbs) || 0,
              fat: Number(d.fat) || 0,
              isEstimated: d.isEstimated !== false,
              note: d.note,
              aiBatchId,
            });
            summaries.push(`Food: ${meal.foodItems}${meal.calories ? ` (~${meal.calories} kcal)` : ""}`);
            break;
          }
          case "delete_meal": {
            if (act.id) {
              deleteMeal(act.id);
              summaries.push("Deleted meal");
            }
            break;
          }
          case "create_walking": {
            const walk = addWalking({
              date: d.date || fallbackDate,
              steps: d.steps,
              distanceKm: d.distanceKm,
              durationMinutes: d.durationMinutes,
              estimatedCalories: d.estimatedCalories,
              note: d.note,
              aiBatchId,
            });
            const parts = [
              walk.steps ? `${walk.steps} steps` : "",
              walk.distanceKm ? `${walk.distanceKm} km` : "",
              walk.durationMinutes ? `${walk.durationMinutes} min` : "",
            ].filter(Boolean);
            summaries.push(`Walk: ${parts.join(" • ") || "logged"}`);
            break;
          }
          case "delete_walking": {
            if (act.id) {
              deleteWalking(act.id);
              summaries.push("Deleted walk");
            }
            break;
          }
          case "create_workout": {
            const wo = addWorkout({
              date: d.date || fallbackDate,
              name: d.name || "Workout",
              category: d.category || "Strength",
              exercises: Array.isArray(d.exercises) ? d.exercises : [],
              durationMinutes: d.durationMinutes,
              cardio: d.cardio,
              estimatedCalories: d.estimatedCalories,
              notes: d.notes,
              aiBatchId,
            });
            summaries.push(`Workout: ${wo.name}`);
            break;
          }
          case "delete_workout": {
            if (act.id) {
              deleteWorkout(act.id);
              summaries.push("Deleted workout");
            }
            break;
          }
          case "upsert_subject": {
            if (d.name) {
              setSubjects((prev) =>
                prev.some((s) => s.name.toLowerCase() === String(d.name).toLowerCase())
                  ? prev
                  : [{ id: crypto.randomUUID(), name: String(d.name), code: d.code, createdAt: nowIso() }, ...prev]
              );
              summaries.push(`Subject: ${d.name}`);
            }
            break;
          }
          case "upsert_project": {
            if (d.name) {
              setProjects((prev) =>
                prev.some((p) => p.name.toLowerCase() === String(d.name).toLowerCase())
                  ? prev
                  : [
                      {
                        id: crypto.randomUUID(),
                        name: String(d.name),
                        description: d.description,
                        deadline: d.deadline,
                        milestones: [],
                        createdAt: nowIso(),
                      },
                      ...prev,
                    ]
              );
              summaries.push(`Project: ${d.name}`);
            }
            break;
          }
          case "save_preference": {
            if (d.key && d.value) {
              addPreference(String(d.key), String(d.value));
              summaries.push(`Preference saved: ${d.value}`);
            }
            break;
          }
          case "delete_preference": {
            if (act.id) {
              deletePreference(act.id);
              summaries.push("Preference removed");
            }
            break;
          }
        }
      }
      return summaries;
    },
    [
      addTask,
      editTask,
      deleteTask,
      addMeal,
      deleteMeal,
      addWalking,
      deleteWalking,
      addWorkout,
      deleteWorkout,
      addPreference,
      deletePreference,
    ]
  );

  const undoAIBatch = useCallback((aiBatchId: string): number => {
    let count = 0;
    setTasks((prev) => {
      const next = prev.filter((t) => t.aiBatchId !== aiBatchId);
      count += prev.length - next.length;
      return next;
    });
    setMeals((prev) => {
      const next = prev.filter((m) => m.aiBatchId !== aiBatchId);
      count += prev.length - next.length;
      return next;
    });
    setWalking((prev) => {
      const next = prev.filter((w) => w.aiBatchId !== aiBatchId);
      count += prev.length - next.length;
      return next;
    });
    setWorkouts((prev) => {
      const next = prev.filter((w) => w.aiBatchId !== aiBatchId);
      count += prev.length - next.length;
      return next;
    });
    return count;
  }, []);

  const confirmProposedPlan = useCallback(
    (blocks: ProposedPlanBlock[], dateKey: string, aiBatchId?: string): number => {
      let added = 0;
      const existingFixed = getEffectiveScheduleForDate(dateKey).filter((t) => t.isFixed || t.isLocked);
      for (const block of blocks) {
        // Do not duplicate fixed college classes already materialized on that day
        const duplicatesFixed =
          block.isFixed &&
          existingFixed.some(
            (fx) =>
              fx.startTime === block.startTime &&
              fx.title.toLowerCase().includes(block.title.toLowerCase().slice(0, 8))
          );
        if (duplicatesFixed) continue;

        addTask({
          category: block.category === "workout" ? "planner" : (block.category as RecordCategory) || "planner",
          title: block.title,
          description: block.description || "",
          date: block.date || dateKey,
          startTime: block.startTime,
          endTime: block.endTime,
          durationMinutes: block.durationMinutes,
          status: "pending",
          priority: block.isFixed ? "high" : "medium",
          isFixed: Boolean(block.isFixed),
          isLocked: Boolean(block.isFixed),
          aiBatchId,
        });
        added += 1;
      }
      return added;
    },
    [addTask, getEffectiveScheduleForDate]
  );

  const buildAIContext = useCallback(
    (targetDateKey: string) => {
      const targetSchedule = getEffectiveScheduleForDate(targetDateKey);
      const pendingTasks = tasks.filter((t) => t.status !== "completed" && !t.startTime);
      const upcomingCommitments = tasks
        .filter((t) => t.date >= todayKey && t.status !== "completed")
        .slice(0, 25);

      return {
        targetDate: targetDateKey,
        targetWeekday: getWeekdayIndex(targetDateKey),
        timetableSlots,
        timetableExceptions: timetableExceptions.filter((e) => e.date >= todayKey),
        targetDayExistingSchedule: targetSchedule.map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          startTime: t.startTime,
          endTime: t.endTime,
          isFixed: t.isFixed,
          isLocked: t.isLocked,
          status: t.status,
        })),
        pendingUnscheduledTasks: pendingTasks.slice(0, 15).map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          date: t.date,
          durationMinutes: t.durationMinutes,
        })),
        upcomingCommitments: upcomingCommitments.map((t) => ({
          id: t.id,
          title: t.title,
          date: t.date,
          startTime: t.startTime,
          endTime: t.endTime,
          category: t.category,
        })),
        subjects: subjects.map((s) => s.name),
        projects: projects.map((p) => p.name),
        preferences: preferences.map((p) => ({ id: p.id, key: p.key, value: p.value })),
        healthSummaryToday: {
          calorieGoal: settings.calorieGoal,
          caloriesConsumed: meals
            .filter((m) => m.date === todayKey)
            .reduce((s, m) => s + (m.calories || 0), 0),
          proteinGrams: meals
            .filter((m) => m.date === todayKey)
            .reduce((s, m) => s + (m.protein || 0), 0),
          workoutsToday: workouts.filter((w) => w.date === todayKey).map((w) => w.name),
          recentWorkouts: workouts.slice(0, 5).map((w) => ({ date: w.date, name: w.name })),
          walkingToday: walking.filter((w) => w.date === todayKey),
        },
      };
    },
    [
      getEffectiveScheduleForDate,
      tasks,
      todayKey,
      timetableSlots,
      timetableExceptions,
      subjects,
      projects,
      preferences,
      settings.calorieGoal,
      meals,
      workouts,
      walking,
    ]
  );

  // ---- Day completion & History ----
  const isDayCompleted = useCallback(
    (dateKey: string) => Boolean(settings.completedDays[dateKey]),
    [settings.completedDays]
  );

  const completeDay = useCallback((dateKey: string) => {
    setSettings((curr) => ({
      ...curr,
      completedDays: {
        ...curr.completedDays,
        [dateKey]: { completedAt: nowIso() },
      },
    }));
  }, []);

  const reopenDay = useCallback((dateKey: string) => {
    setSettings((curr) => {
      const next = { ...curr.completedDays };
      delete next[dateKey];
      return { ...curr, completedDays: next };
    });
  }, []);

  const getHistoryForDate = useCallback(
    (dateKey: string): DayHistorySummary => {
      const effective = getEffectiveScheduleForDate(dateKey);
      const dayTasks = tasks.filter((t) => t.date === dateKey);
      return {
        date: dateKey,
        planned: effective,
        completed: effective.filter((t) => t.status === "completed"),
        unfinished: effective.filter((t) => t.status !== "completed"),
        dsa: dayTasks.filter((t) => t.category === "dsa"),
        academic: dayTasks.filter((t) => t.category === "academic"),
        project: dayTasks.filter((t) => t.category === "project"),
        meals: meals.filter((m) => m.date === dateKey),
        walking: walking.filter((w) => w.date === dateKey),
        workouts: workouts.filter((w) => w.date === dateKey),
      };
    },
    [getEffectiveScheduleForDate, tasks, meals, walking, workouts]
  );

  const clearAllData = useCallback(async () => {
    setTasks([]);
    setTimetableSlots([]);
    setTimetableExceptions([]);
    setSubjects([]);
    setProjects([]);
    setMeals([]);
    setWalking([]);
    setWorkouts([]);
    setPreferences([]);
    setMessages([]);
    setSettings((curr) => ({ ...DEFAULT_SETTINGS, theme: curr.theme, timezone: curr.timezone }));
    Object.values(STORAGE_KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
    if (isSupabaseConfigured()) {
      try {
        const supabase = getSupabase();
        await supabase?.from("planner_data").delete().eq("workspace_id", WORKSPACE_ID);
      } catch {
        // ignore
      }
    }
    return true;
  }, []);

  const value = useMemo<PlanoraContextValue>(
    () => ({
      isReady,
      tasks,
      timetableSlots,
      timetableExceptions,
      subjects,
      projects,
      meals,
      walking,
      workouts,
      preferences,
      settings,
      messages,
      todayKey,
      theme: settings.theme,
      toggleTheme,
      setTheme,
      updateSettings,
      addTask,
      editTask,
      deleteTask,
      restoreTask,
      toggleTaskComplete,
      setTimetableSlotsBulk,
      addTimetableSlot,
      updateTimetableSlot,
      deleteTimetableSlot,
      addTimetableException,
      removeTimetableException,
      getEffectiveScheduleForDate,
      addSubject,
      updateSubject,
      deleteSubject,
      addProject,
      updateProject,
      deleteProject,
      addMeal,
      editMeal,
      deleteMeal,
      addWalking,
      editWalking,
      deleteWalking,
      addWorkout,
      editWorkout,
      deleteWorkout,
      addPreference,
      deletePreference,
      setMessages,
      executeAIActions,
      undoAIBatch,
      confirmProposedPlan,
      buildAIContext,
      isDayCompleted,
      completeDay,
      reopenDay,
      getHistoryForDate,
      clearAllData,
    }),
    [
      isReady,
      tasks,
      timetableSlots,
      timetableExceptions,
      subjects,
      projects,
      meals,
      walking,
      workouts,
      preferences,
      settings,
      messages,
      todayKey,
      toggleTheme,
      setTheme,
      updateSettings,
      addTask,
      editTask,
      deleteTask,
      restoreTask,
      toggleTaskComplete,
      setTimetableSlotsBulk,
      addTimetableSlot,
      updateTimetableSlot,
      deleteTimetableSlot,
      addTimetableException,
      removeTimetableException,
      getEffectiveScheduleForDate,
      addSubject,
      updateSubject,
      deleteSubject,
      addProject,
      updateProject,
      deleteProject,
      addMeal,
      editMeal,
      deleteMeal,
      addWalking,
      editWalking,
      deleteWalking,
      addWorkout,
      editWorkout,
      deleteWorkout,
      addPreference,
      deletePreference,
      executeAIActions,
      undoAIBatch,
      confirmProposedPlan,
      buildAIContext,
      isDayCompleted,
      completeDay,
      reopenDay,
      getHistoryForDate,
      clearAllData,
    ]
  );

  return <PlanoraContext.Provider value={value}>{children}</PlanoraContext.Provider>;
}

export function usePlanora() {
  const ctx = useContext(PlanoraContext);
  if (!ctx) throw new Error("usePlanora must be used within PlanoraProvider");
  return ctx;
}

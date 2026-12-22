import { useEffect, useMemo, useRef, useState } from "react";
import { processAIMessage } from "../api/llm.ts";
import { usePlanora } from "../context/PlanoraContext";
import type {
  HealthSuggestion,
  MealEntry,
  MealType,
  WalkingEntry,
  WorkoutEntry,
  WorkoutExercise,
} from "../types";
import { formatDate, getLastNDays, nowInTimezone } from "../utils/date.ts";

type HealthTab = "food" | "walking" | "workout";

interface SectionHealthProps {
  onToast: (msg: string) => void;
}

export default function SectionHealth({ onToast }: SectionHealthProps) {
  const {
    meals,
    walking,
    workouts,
    settings,
    todayKey,
    addMeal,
    editMeal,
    deleteMeal,
    addWalking,
    editWalking,
    deleteWalking,
    addWorkout,
    editWorkout,
    deleteWorkout,
    buildAIContext,
  } = usePlanora();

  const [activeTab, setActiveTab] = useState<HealthTab>("food");
  const [modal, setModal] = useState<{ open: boolean; kind: HealthTab; item: any }>({
    open: false,
    kind: "food",
    item: null,
  });

  // On-demand suggestion state (ONLY populated when user explicitly asks)
  const [askText, setAskText] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<HealthSuggestion | null>(null);
  const [suggestionReply, setSuggestionReply] = useState<string | null>(null);

  const todaysMeals = useMemo(() => meals.filter((m) => m.date === todayKey), [meals, todayKey]);
  const todaysWalking = useMemo(() => walking.filter((w) => w.date === todayKey), [walking, todayKey]);
  const todaysWorkouts = useMemo(() => workouts.filter((w) => w.date === todayKey), [workouts, todayKey]);

  const caloriesToday = useMemo(
    () => todaysMeals.reduce((s, m) => s + (Number(m.calories) || 0), 0),
    [todaysMeals]
  );
  const proteinToday = useMemo(
    () => todaysMeals.reduce((s, m) => s + (Number(m.protein) || 0), 0),
    [todaysMeals]
  );
  const carbsToday = useMemo(
    () => todaysMeals.reduce((s, m) => s + (Number(m.carbs) || 0), 0),
    [todaysMeals]
  );
  const fatToday = useMemo(
    () => todaysMeals.reduce((s, m) => s + (Number(m.fat) || 0), 0),
    [todaysMeals]
  );

  // 7-day calorie intake trend
  const calorieTrend = useMemo(() => {
    const days = getLastNDays(todayKey, 7);
    const sums: Record<string, number> = {};
    for (const m of meals) {
      sums[m.date] = (sums[m.date] || 0) + (Number(m.calories) || 0);
    }
    const maxVal = Math.max(settings.calorieGoal || 2200, ...days.map((d) => sums[d] || 0), 1);
    return days.map((d) => ({
      date: d,
      kcal: sums[d] || 0,
      pct: Math.round(((sums[d] || 0) / maxVal) * 100),
    }));
  }, [meals, todayKey, settings.calorieGoal]);

  // Walking totals today (only from logged entries; never fabricate missing fields)
  const stepsToday = useMemo(() => {
    const hasSteps = todaysWalking.some((w) => w.steps !== undefined);
    if (!hasSteps) return null;
    return todaysWalking.reduce((s, w) => s + (w.steps || 0), 0);
  }, [todaysWalking]);

  const distanceToday = useMemo(() => {
    const hasDist = todaysWalking.some((w) => w.distanceKm !== undefined);
    if (!hasDist) return null;
    return Number(todaysWalking.reduce((s, w) => s + (w.distanceKm || 0), 0).toFixed(2));
  }, [todaysWalking]);

  const walkMinutesToday = useMemo(() => {
    const hasDur = todaysWalking.some((w) => w.durationMinutes !== undefined);
    if (!hasDur) return null;
    return todaysWalking.reduce((s, w) => s + (w.durationMinutes || 0), 0);
  }, [todaysWalking]);

  const walkCaloriesToday = useMemo(
    () => todaysWalking.reduce((s, w) => s + (w.estimatedCalories || 0), 0),
    [todaysWalking]
  );

  // Workout totals today (strictly separate from intake & walking)
  const workoutMinutesToday = useMemo(
    () => todaysWorkouts.reduce((s, w) => s + (w.durationMinutes || 0), 0),
    [todaysWorkouts]
  );
  const workoutCaloriesToday = useMemo(
    () => todaysWorkouts.reduce((s, w) => s + (w.estimatedCalories || 0), 0),
    [todaysWorkouts]
  );

  const handleSave = (kind: HealthTab, values: any, editing: any) => {
    if (kind === "food") {
      if (editing) {
        editMeal(editing.id, values);
        onToast("Meal updated.");
      } else {
        addMeal(values);
        onToast("Meal logged.");
      }
    } else if (kind === "walking") {
      if (editing) {
        editWalking(editing.id, values);
        onToast("Walk updated.");
      } else {
        addWalking(values);
        onToast("Walk logged.");
      }
    } else {
      if (editing) {
        editWorkout(editing.id, values);
        onToast("Workout updated.");
      } else {
        addWorkout(values);
        onToast("Workout logged.");
      }
    }
    setModal({ open: false, kind, item: null });
  };

  const handleAskSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = askText.trim();
    if (!q || isAsking) return;
    setIsAsking(true);
    setAskError(null);
    try {
      const tzNow = nowInTimezone(settings.timezone);
      const res = await processAIMessage({
        message: q,
        current_date: tzNow.dateKey,
        current_time: tzNow.timeHHMM,
        timezone: settings.timezone,
        mode: "health_suggestion",
        target_date: todayKey,
        context: buildAIContext(todayKey),
        history: [],
      });
      setSuggestionReply(res.reply || null);
      setSuggestion(res.healthSuggestion || null);
      setAskText("");
    } catch (err: any) {
      setAskError(err?.message || "Could not get suggestion.");
    } finally {
      setIsAsking(false);
    }
  };

  const caloriePct =
    settings.calorieGoal > 0
      ? Math.min(100, Math.round((caloriesToday / settings.calorieGoal) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[var(--border-color)] pb-5">
        <div>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            Health
          </h2>
          <p className="font-mono text-xs text-[var(--text-muted)] mt-1">
            Food intake, walking, and workouts • Intake and exercise expenditure stay separate
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            {(
              [
                { id: "food", label: "Food" },
                { id: "walking", label: "Activity" },
                { id: "workout", label: "Workouts" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === t.id
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setModal({ open: true, kind: activeTab, item: null })}
            className="btn-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
            <span>
              {activeTab === "food" ? "Log Food" : activeTab === "walking" ? "Log Walk" : "Log Workout"}
            </span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-card-dark p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-white/75">
              Calories Consumed
            </span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/80">
              Est.
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display font-extrabold text-4xl text-white">{caloriesToday}</span>
            <span className="font-mono text-xs text-white/70">
              {settings.calorieGoal > 0 ? `/ ${settings.calorieGoal} kcal` : "kcal"}
            </span>
          </div>
          {settings.calorieGoal > 0 && (
            <div className="mt-3 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${caloriePct}%`,
                  backgroundColor: "var(--accent-primary)",
                }}
              />
            </div>
          )}
        </div>

        <div className="p-card p-5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Walking Today
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display font-extrabold text-4xl">
              {stepsToday !== null ? stepsToday.toLocaleString() : walkMinutesToday !== null ? walkMinutesToday : distanceToday !== null ? distanceToday : 0}
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {stepsToday !== null ? "steps" : walkMinutesToday !== null ? "min" : distanceToday !== null ? "km" : "logged"}
            </span>
          </div>
          <p className="font-mono text-[11px] text-[var(--text-muted)] mt-2 m-0">
            {[
              distanceToday !== null ? `${distanceToday} km` : null,
              walkMinutesToday !== null ? `${walkMinutesToday} min` : null,
              walkCaloriesToday > 0 ? `~${walkCaloriesToday} kcal est.` : null,
            ]
              .filter(Boolean)
              .join(" • ") || "No walking logged today"}
          </p>
        </div>

        <div className="p-card-pink p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider opacity-85">
              Workouts Today
            </span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fitness_center
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display font-extrabold text-4xl">{todaysWorkouts.length}</span>
            <span className="font-mono text-xs opacity-85">
              {workoutMinutesToday > 0 ? `• ${workoutMinutesToday} min` : "sessions"}
            </span>
          </div>
          <p className="font-mono text-[11px] opacity-85 mt-2 m-0">
            {workoutCaloriesToday > 0
              ? `~${workoutCaloriesToday} kcal exercise est. (separate)`
              : "Expenditure tracked separately"}
          </p>
        </div>
      </div>

      {/* FOOD TAB */}
      {activeTab === "food" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-6">
            {/* Macros */}
            <div className="p-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">Macros Today</h3>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)]">
                  Estimated
                </span>
              </div>
              {[
                { label: "Protein", val: Math.round(proteinToday), color: "#8052FF" },
                { label: "Carbs", val: Math.round(carbsToday), color: "#F9B830" },
                { label: "Fat", val: Math.round(fatToday), color: "#FF4691" },
              ].map((m) => {
                const totalMacro = proteinToday + carbsToday + fatToday || 1;
                const pct = Math.round((m.val / totalMacro) * 100);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono">
                      <span>{m.label}</span>
                      <span>
                        {m.val}g ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--bg-panel)] overflow-hidden border border-[var(--border-subtle)]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 7-day trend */}
            <div className="p-card p-5 space-y-3">
              <h3 className="font-display font-bold text-lg">7-Day Intake Trend</h3>
              <div className="h-32 flex items-end gap-2 pt-4">
                {calorieTrend.map((d) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-md"
                      style={{
                        height: `${Math.max(d.kcal > 0 ? 12 : 4, d.pct)}%`,
                        backgroundColor: d.kcal > 0 ? "#8052FF" : "var(--border-subtle)",
                      }}
                      title={`${formatDate(d.date)}: ${d.kcal} kcal`}
                    />
                    <span className="font-mono text-[9px] text-[var(--text-muted)]">
                      {d.date.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Food History */}
          <div className="lg:col-span-7 p-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg">Food History</h3>
            {meals.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  No meals recorded yet. Log what you ate or tell the assistant.
                </p>
                <button
                  type="button"
                  onClick={() => setModal({ open: true, kind: "food", item: null })}
                  className="btn-secondary"
                >
                  Log Meal
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {meals.map((meal) => (
                  <article
                    key={meal.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-semibold text-sm">{meal.foodItems}</h4>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--border-subtle)] capitalize">
                          {meal.mealType}
                        </span>
                        {meal.isEstimated && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-muted)]">
                            est.
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[var(--text-muted)] m-0 mt-1">
                        {formatDate(meal.date)} • {meal.calories} kcal • {meal.protein}g P •{" "}
                        {meal.carbs}g C • {meal.fat}g F
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setModal({ open: true, kind: "food", item: meal })}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        title="Edit"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteMeal(meal.id);
                          onToast("Meal deleted.");
                        }}
                        className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                        title="Delete"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WALKING TAB */}
      {activeTab === "walking" && (
        <div className="p-card p-5 space-y-3">
          <h3 className="font-display font-bold text-lg">Walking &amp; Activity Log</h3>
          {walking.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                No walking logged yet. Enter steps, distance, or duration — only what you know.
              </p>
              <button
                type="button"
                onClick={() => setModal({ open: true, kind: "walking", item: null })}
                className="btn-secondary"
              >
                Log Walk
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {walking.map((w) => (
                <article
                  key={w.id}
                  className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm m-0">
                      {[
                        w.steps !== undefined ? `${w.steps.toLocaleString()} steps` : null,
                        w.distanceKm !== undefined ? `${w.distanceKm} km` : null,
                        w.durationMinutes !== undefined ? `${w.durationMinutes} min` : null,
                      ]
                        .filter(Boolean)
                        .join(" • ") || "Walk logged"}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)] m-0 mt-1">
                      {formatDate(w.date)}
                      {w.estimatedCalories ? ` • ~${w.estimatedCalories} kcal est.` : ""}
                    </p>
                    {w.note && <p className="text-xs text-[var(--text-muted)] mt-1 m-0">{w.note}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setModal({ open: true, kind: "walking", item: w })}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteWalking(w.id);
                        onToast("Walk deleted.");
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WORKOUTS TAB */}
      {activeTab === "workout" && (
        <div className="p-card p-5 space-y-3">
          <h3 className="font-display font-bold text-lg">Workouts</h3>
          {workouts.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                No workouts logged yet. Record exercises, sets, reps, weight, or cardio manually or via the assistant.
              </p>
              <button
                type="button"
                onClick={() => setModal({ open: true, kind: "workout", item: null })}
                className="btn-secondary"
              >
                Log Workout
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {workouts.map((w) => (
                <article
                  key={w.id}
                  className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm">{w.name}</h4>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--border-subtle)]">
                          {w.category}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                        {formatDate(w.date)}
                        {w.durationMinutes ? ` • ${w.durationMinutes} min` : ""}
                        {w.estimatedCalories ? ` • ~${w.estimatedCalories} kcal est.` : ""}
                        {w.cardio ? ` • Cardio: ${w.cardio}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setModal({ open: true, kind: "workout", item: w })}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteWorkout(w.id);
                          onToast("Workout deleted.");
                        }}
                        className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </div>
                  {w.exercises && w.exercises.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {w.exercises.map((ex, i) => (
                        <span
                          key={i}
                          className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                        >
                          {ex.name}
                          {ex.sets && ex.reps ? ` ${ex.sets}×${ex.reps}` : ""}
                          {ex.weight ? ` @ ${ex.weight}${ex.unit || "kg"}` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                  {w.notes && <p className="text-xs text-[var(--text-muted)] m-0">{w.notes}</p>}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Optional On-Demand Suggestion Input (NEVER auto-generates, NEVER auto-logs) */}
      <div className="p-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base">Ask Assistant (Optional)</h3>
            <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">
              Suggestions appear only when you ask and are never logged automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handleAskSuggestion} className="flex flex-col sm:flex-row gap-2">
          <input
            className="p-input flex-1"
            value={askText}
            onChange={(e) => setAskText(e.target.value)}
            placeholder='e.g. "What workout can I do today?" or "What can I eat to increase protein?"'
          />
          <button type="submit" disabled={isAsking || !askText.trim()} className="btn-secondary">
            {isAsking ? "Thinking…" : "Ask"}
          </button>
        </form>

        {askError && <p className="text-xs font-mono text-[#FF4691] m-0">{askError}</p>}

        {(suggestionReply || suggestion) && (
          <div className="p-4 rounded-2xl border-2 border-dashed border-[var(--border-color)] bg-[var(--bg-panel)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--text-primary)] text-[var(--text-inverse)] font-semibold">
                Suggestion — Not Logged
              </span>
              <button
                type="button"
                onClick={() => {
                  setSuggestion(null);
                  setSuggestionReply(null);
                }}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Dismiss
              </button>
            </div>
            {suggestionReply && <p className="text-sm m-0">{suggestionReply}</p>}
            {suggestion?.items?.length ? (
              <div className="space-y-2">
                {suggestion.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-semibold m-0">{item.label}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">{item.details}</p>
                    </div>
                    {item.logged ? (
                      <span className="font-mono text-[10px] text-[#9BE067] font-semibold">Logged</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (suggestion.kind === "meal") {
                            addMeal({
                              date: todayKey,
                              mealType: "snack",
                              foodItems: item.label,
                              calories: item.calories || 0,
                              protein: item.protein || 0,
                              carbs: item.carbs || 0,
                              fat: item.fat || 0,
                              isEstimated: true,
                            });
                            onToast("Confirmed meal logged.");
                          } else {
                            addWorkout({
                              date: todayKey,
                              name: item.label,
                              category: "Strength",
                              durationMinutes: item.durationMinutes || 30,
                              notes: item.details,
                            });
                            onToast("Confirmed workout logged.");
                          }
                          setSuggestion((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  items: prev.items.map((it, i) =>
                                    i === idx ? { ...it, logged: true } : it
                                  ),
                                }
                              : null
                          );
                        }}
                        className="btn-secondary py-1 px-2.5 text-xs"
                      >
                        Confirm &amp; Log
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <HealthEntryModal
        open={modal.open}
        kind={modal.kind}
        item={modal.item}
        defaultDate={todayKey}
        onClose={() => setModal({ open: false, kind: modal.kind, item: null })}
        onSave={(values) => handleSave(modal.kind, values, modal.item)}
      />
    </div>
  );
}

function HealthEntryModal({
  open,
  kind,
  item,
  defaultDate,
  onClose,
  onSave,
}: {
  open: boolean;
  kind: HealthTab;
  item: any;
  defaultDate: string;
  onClose: () => void;
  onSave: (values: any) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [date, setDate] = useState(defaultDate);
  // Food
  const [mealType, setMealType] = useState<MealType>("lunch");
  const [foodItems, setFoodItems] = useState("");
  const [quantity, setQuantity] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  // Walk
  const [steps, setSteps] = useState("");
  const [distanceKm, setDistanceKm] = useState("");
  const [walkMinutes, setWalkMinutes] = useState("");
  const [walkCal, setWalkCal] = useState("");
  const [walkNote, setWalkNote] = useState("");
  // Workout
  const [workoutName, setWorkoutName] = useState("");
  const [workoutCat, setWorkoutCat] = useState("Strength");
  const [workoutDur, setWorkoutDur] = useState("");
  const [cardio, setCardio] = useState("");
  const [workoutCal, setWorkoutCal] = useState("");
  const [workoutNotes, setWorkoutNotes] = useState("");
  const [exercisesText, setExercisesText] = useState("");

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setDate(item?.date || defaultDate);
    setMealType(item?.mealType || "lunch");
    setFoodItems(item?.foodItems || "");
    setQuantity(item?.quantity || "");
    setCalories(item?.calories !== undefined ? String(item.calories) : "");
    setProtein(item?.protein !== undefined ? String(item.protein) : "");
    setCarbs(item?.carbs !== undefined ? String(item.carbs) : "");
    setFat(item?.fat !== undefined ? String(item.fat) : "");
    setSteps(item?.steps !== undefined ? String(item.steps) : "");
    setDistanceKm(item?.distanceKm !== undefined ? String(item.distanceKm) : "");
    setWalkMinutes(item?.durationMinutes !== undefined ? String(item.durationMinutes) : "");
    setWalkCal(item?.estimatedCalories !== undefined ? String(item.estimatedCalories) : "");
    setWalkNote(item?.note || "");
    setWorkoutName(item?.name || "");
    setWorkoutCat(item?.category || "Strength");
    setWorkoutDur(item?.durationMinutes !== undefined ? String(item.durationMinutes) : "");
    setCardio(item?.cardio || "");
    setWorkoutCal(item?.estimatedCalories !== undefined ? String(item.estimatedCalories) : "");
    setWorkoutNotes(item?.notes || "");
    setExercisesText(
      Array.isArray(item?.exercises)
        ? item.exercises
            .map((e: WorkoutExercise) =>
              [e.name, e.sets && e.reps ? `${e.sets}x${e.reps}` : "", e.weight ? `${e.weight}${e.unit || "kg"}` : ""]
                .filter(Boolean)
                .join(" ")
            )
            .join(", ")
        : ""
    );
  }, [open, item, defaultDate]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === "food") {
      if (!foodItems.trim()) return;
      onSave({
        date,
        mealType,
        foodItems: foodItems.trim(),
        quantity: quantity.trim() || undefined,
        calories: Number(calories) || 0,
        protein: Number(protein) || 0,
        carbs: Number(carbs) || 0,
        fat: Number(fat) || 0,
        isEstimated: true,
      } satisfies Partial<MealEntry>);
    } else if (kind === "walking") {
      onSave({
        date,
        steps: steps !== "" ? Number(steps) : undefined,
        distanceKm: distanceKm !== "" ? Number(distanceKm) : undefined,
        durationMinutes: walkMinutes !== "" ? Number(walkMinutes) : undefined,
        estimatedCalories: walkCal !== "" ? Number(walkCal) : undefined,
        note: walkNote.trim() || undefined,
      } satisfies Partial<WalkingEntry>);
    } else {
      if (!workoutName.trim()) return;
      const exercises: WorkoutExercise[] = exercisesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((raw) => ({ name: raw }));
      onSave({
        date,
        name: workoutName.trim(),
        category: workoutCat.trim() || "Strength",
        exercises,
        durationMinutes: workoutDur !== "" ? Number(workoutDur) : undefined,
        cardio: cardio.trim() || undefined,
        estimatedCalories: workoutCal !== "" ? Number(workoutCal) : undefined,
        notes: workoutNotes.trim() || undefined,
      } satisfies Partial<WorkoutEntry>);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="health-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-card w-[min(94vw,500px)] p-6">
        <div className="flex items-center justify-between mb-4">
          <h1 id="health-modal-title" className="font-display font-bold text-xl">
            {item ? "Edit" : "Log"}{" "}
            {kind === "food" ? "Meal" : kind === "walking" ? "Walk" : "Workout"}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-panel)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="font-mono text-[11px] uppercase text-[var(--text-muted)] block mb-1">
              Date
            </label>
            <input className="p-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          {kind === "food" && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {(["breakfast", "lunch", "dinner", "snack"] as MealType[]).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setMealType(mt)}
                    className={`py-1.5 rounded-xl text-xs capitalize border ${
                      mealType === mt
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] border-[var(--border-color)] font-semibold"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {mt}
                  </button>
                ))}
              </div>
              <div>
                <label className="font-mono text-[11px] uppercase text-[var(--text-muted)] block mb-1">
                  Food items
                </label>
                <input
                  className="p-input"
                  value={foodItems}
                  onChange={(e) => setFoodItems(e.target.value)}
                  placeholder="e.g. 3 idlis, sambar, 2 boiled eggs"
                  required
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Calories (est.)</label>
                  <input className="p-input" type="number" min="0" value={calories} onChange={(e) => setCalories(e.target.value)} />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Protein (g)</label>
                  <input className="p-input" type="number" min="0" value={protein} onChange={(e) => setProtein(e.target.value)} />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Carbs (g)</label>
                  <input className="p-input" type="number" min="0" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Fat (g)</label>
                  <input className="p-input" type="number" min="0" value={fat} onChange={(e) => setFat(e.target.value)} />
                </div>
              </div>
            </>
          )}

          {kind === "walking" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Steps (optional)</label>
                  <input className="p-input" type="number" min="0" value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="e.g. 6000" />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Distance km (optional)</label>
                  <input className="p-input" type="number" step="0.1" min="0" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="e.g. 3.2" />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Duration min (optional)</label>
                  <input className="p-input" type="number" min="0" value={walkMinutes} onChange={(e) => setWalkMinutes(e.target.value)} placeholder="e.g. 30" />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Est. kcal (optional)</label>
                  <input className="p-input" type="number" min="0" value={walkCal} onChange={(e) => setWalkCal(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Note (optional)</label>
                <input className="p-input" value={walkNote} onChange={(e) => setWalkNote(e.target.value)} />
              </div>
            </>
          )}

          {kind === "workout" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Workout name</label>
                  <input className="p-input" value={workoutName} onChange={(e) => setWorkoutName(e.target.value)} placeholder="e.g. Chest & Triceps" required autoFocus />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Category</label>
                  <input className="p-input" value={workoutCat} onChange={(e) => setWorkoutCat(e.target.value)} placeholder="Strength" />
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Exercises (optional, comma-separated)</label>
                <input className="p-input" value={exercisesText} onChange={(e) => setExercisesText(e.target.value)} placeholder="Bench press 3x10 60kg, Incline DB" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Duration (min)</label>
                  <input className="p-input" type="number" min="0" value={workoutDur} onChange={(e) => setWorkoutDur(e.target.value)} />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Cardio</label>
                  <input className="p-input" value={cardio} onChange={(e) => setCardio(e.target.value)} placeholder="20m run" />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">Est. kcal</label>
                  <input className="p-input" type="number" min="0" value={workoutCal} onChange={(e) => setWorkoutCal(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Notes (optional)</label>
                <textarea className="p-input" rows={2} value={workoutNotes} onChange={(e) => setWorkoutNotes(e.target.value)} />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

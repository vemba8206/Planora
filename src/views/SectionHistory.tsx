import { useMemo, useState } from "react";
import TaskModal from "../components/TaskModal";
import { usePlanora } from "../context/PlanoraContext";
import type { PlanRecord } from "../types";
import { addDays, formatDate, formatTime } from "../utils/date.ts";

interface SectionHistoryProps {
  onOpenSettings: () => void;
  onToast: (msg: string, actionLabel?: string, onAction?: () => void) => void;
}

export default function SectionHistory({ onOpenSettings, onToast }: SectionHistoryProps) {
  const {
    tasks,
    meals,
    walking,
    workouts,
    todayKey,
    editTask,
    deleteTask,
    restoreTask,
    toggleTaskComplete,
    deleteMeal,
    deleteWalking,
    deleteWorkout,
    isDayCompleted,
    completeDay,
    reopenDay,
    getHistoryForDate,
  } = usePlanora();

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [editModal, setEditModal] = useState<{ open: boolean; task: PlanRecord | null }>({
    open: false,
    task: null,
  });

  const datesWithRecords = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => t.date && set.add(t.date));
    meals.forEach((m) => m.date && set.add(m.date));
    walking.forEach((w) => w.date && set.add(w.date));
    workouts.forEach((w) => w.date && set.add(w.date));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [tasks, meals, walking, workouts]);

  const history = useMemo(
    () => getHistoryForDate(selectedDate),
    [getHistoryForDate, selectedDate]
  );

  const dayCompleted = isDayCompleted(selectedDate);
  const yesterdayKey = addDays(todayKey, -1);

  const labelForDate = (d: string) => {
    if (d === todayKey) return "Today";
    if (d === yesterdayKey) return "Yesterday";
    return formatDate(d);
  };

  const handleDeleteTask = (id: string) => {
    const removed = deleteTask(id);
    if (removed) {
      onToast("Record deleted.", "Undo", () => {
        restoreTask(removed);
        onToast("Record restored.");
      });
    }
  };

  const hasAnyRecordOnDate =
    history.planned.length > 0 ||
    history.dsa.length > 0 ||
    history.academic.length > 0 ||
    history.project.length > 0 ||
    history.meals.length > 0 ||
    history.walking.length > 0 ||
    history.workouts.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[var(--border-color)] pb-5">
        <div>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            History
          </h2>
          <p className="font-mono text-xs text-[var(--text-muted)] mt-1">
            Inspect any date, complete a day without altering unfinished tasks, or manage saved data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Select history date"
            className="p-input w-auto font-mono text-xs py-1.5"
          />
          {dayCompleted ? (
            <button
              type="button"
              onClick={() => {
                reopenDay(selectedDate);
                onToast("Day reopened.");
              }}
              className="btn-secondary"
            >
              Reopen Day
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                completeDay(selectedDate);
                onToast("Day completed. Unfinished tasks remain unfinished.");
              }}
              className="btn-primary"
            >
              Complete Day
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-secondary"
            title="Data management & settings"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">settings</span>
            <span>Data</span>
          </button>
        </div>
      </div>

      {/* Quick date pills (dates with actual data) */}
      {datesWithRecords.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {datesWithRecords.slice(0, 14).map((d) => {
            const active = d === selectedDate;
            const done = isDayCompleted(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`px-3 py-1.5 rounded-full font-mono text-xs border transition-colors flex items-center gap-1.5 ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] border-[var(--border-color)] font-semibold"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{labelForDate(d)}</span>
                {done && (
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    verified
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Day Status Bar */}
      <div className="p-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center border ${
              dayCompleted
                ? "bg-[#9BE067] text-black border-black"
                : "bg-[var(--bg-panel)] border-[var(--border-subtle)]"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {dayCompleted ? "check_circle" : "calendar_today"}
            </span>
          </span>
          <div>
            <p className="font-semibold text-sm m-0">
              {labelForDate(selectedDate)} — {dayCompleted ? "Completed" : "Open"}
            </p>
            <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">
              {history.planned.length} planned • {history.completed.length} completed •{" "}
              {history.unfinished.length} unfinished
            </p>
          </div>
        </div>
        {dayCompleted && (
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            Unfinished tasks preserved as unfinished.
          </span>
        )}
      </div>

      {!hasAnyRecordOnDate ? (
        <div className="p-card p-10 text-center">
          <p className="text-sm font-medium m-0">No records for {labelForDate(selectedDate)}</p>
          <p className="font-mono text-xs text-[var(--text-muted)] mt-1 m-0">
            Select another date or log activities in Planner, Study, or Health.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Planned / Completed / Unfinished */}
          <div className="lg:col-span-6 p-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Schedule &amp; Tasks</h3>

            {history.completed.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] m-0">
                  Completed ({history.completed.length})
                </p>
                {history.completed.map((t) => (
                  <HistoryTaskRow
                    key={t.id}
                    task={t}
                    onToggle={() => !t.sourceTimetableId && toggleTaskComplete(t.id)}
                    onEdit={() => !t.sourceTimetableId && setEditModal({ open: true, task: t })}
                    onDelete={() => !t.sourceTimetableId && handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            )}

            {history.unfinished.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] m-0">
                  Unfinished ({history.unfinished.length})
                </p>
                {history.unfinished.map((t) => (
                  <HistoryTaskRow
                    key={t.id}
                    task={t}
                    onToggle={() => !t.sourceTimetableId && toggleTaskComplete(t.id)}
                    onEdit={() => !t.sourceTimetableId && setEditModal({ open: true, task: t })}
                    onDelete={() => !t.sourceTimetableId && handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            )}

            {history.planned.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]">No planned tasks on this date.</p>
            )}
          </div>

          {/* Study & Health Breakdown */}
          <div className="lg:col-span-6 space-y-6">
            {/* Study summary */}
            <div className="p-card p-5 space-y-3">
              <h3 className="font-display font-bold text-lg">Study</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">DSA</p>
                  <p className="font-display font-bold text-lg m-0">
                    {history.dsa.reduce((s, d) => s + (d.problemsCount || 1), 0)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">Academic</p>
                  <p className="font-display font-bold text-lg m-0">
                    {history.academic.reduce((s, a) => s + (a.durationMinutes || 0), 0)}m
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">Projects</p>
                  <p className="font-display font-bold text-lg m-0">
                    {history.project.reduce((s, p) => s + (p.durationMinutes || 0), 0)}m
                  </p>
                </div>
              </div>
            </div>

            {/* Health summary */}
            <div className="p-card p-5 space-y-3">
              <h3 className="font-display font-bold text-lg">Food, Walking &amp; Workouts</h3>

              <div className="space-y-2">
                {history.meals.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate">
                      <strong>Food:</strong> {m.foodItems} ({m.calories} kcal est.)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        deleteMeal(m.id);
                        onToast("Meal deleted.");
                      }}
                      className="text-[var(--text-muted)] hover:text-[#FF4691]"
                      title="Delete meal"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                ))}

                {history.walking.map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate">
                      <strong>Walk:</strong>{" "}
                      {[
                        w.steps !== undefined ? `${w.steps} steps` : null,
                        w.distanceKm !== undefined ? `${w.distanceKm} km` : null,
                        w.durationMinutes !== undefined ? `${w.durationMinutes} min` : null,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        deleteWalking(w.id);
                        onToast("Walk deleted.");
                      }}
                      className="text-[var(--text-muted)] hover:text-[#FF4691]"
                      title="Delete walk"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                ))}

                {history.workouts.map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate">
                      <strong>Workout:</strong> {w.name}
                      {w.durationMinutes ? ` (${w.durationMinutes} min)` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        deleteWorkout(w.id);
                        onToast("Workout deleted.");
                      }}
                      className="text-[var(--text-muted)] hover:text-[#FF4691]"
                      title="Delete workout"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                ))}

                {history.meals.length === 0 &&
                  history.walking.length === 0 &&
                  history.workouts.length === 0 && (
                    <p className="text-xs text-[var(--text-muted)] m-0">
                      No health records on this date.
                    </p>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}

      <TaskModal
        open={editModal.open}
        task={editModal.task}
        initialDate={selectedDate}
        onClose={() => setEditModal({ open: false, task: null })}
        onSave={(values, editing) => {
          if (editing) {
            editTask(editing.id, values);
            onToast("Record updated.");
          }
          setEditModal({ open: false, task: null });
        }}
      />
    </div>
  );
}

function HistoryTaskRow({
  task,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: PlanRecord;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isTimetable = Boolean(task.sourceTimetableId);
  return (
    <div className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onToggle}
        disabled={isTimetable}
        className="flex items-center gap-2 text-left min-w-0 flex-1"
      >
        <span className="w-4 h-4 rounded-full border border-[var(--border-color)] flex items-center justify-center text-[10px] shrink-0">
          {task.status === "completed" ? "✓" : ""}
        </span>
        <div className="min-w-0">
          <p
            className={`text-xs font-medium truncate m-0 ${
              task.status === "completed" ? "line-through text-[var(--text-muted)]" : ""
            }`}
          >
            {task.title}
          </p>
          <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">
            {task.category}
            {task.startTime ? ` • ${formatTime(task.startTime)}` : ""}
            {task.durationMinutes ? ` • ${task.durationMinutes}m` : ""}
          </p>
        </div>
      </button>
      {!isTimetable && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onEdit}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Edit"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
            title="Delete"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
          </button>
        </div>
      )}
    </div>
  );
}

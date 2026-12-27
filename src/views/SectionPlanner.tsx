import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import CentralAIInput from "../components/CentralAIInput";
import TaskModal from "../components/TaskModal";
import TimetableModal from "../components/TimetableModal";
import { usePlanora } from "../context/PlanoraContext";
import type { PlanRecord } from "../types";
import {
  addDays,
  computeOverlapLayout,
  formatDate,
  formatDateFull,
  formatTime,
  getWeekDateKeys,
  minutesToTime,
  nowInTimezone,
  WEEKDAY_NAMES,
} from "../utils/date.ts";

const HOLD_THRESHOLD_MS = 1200;
const HOLD_FEEDBACK_MS = 600;

const DAY_START_HOUR = 6; // 06:00
const DAY_END_HOUR = 24; // 24:00
const PX_PER_MINUTE = 0.9; // 54px per hour

interface SectionPlannerProps {
  activeDate: string;
  setActiveDate: (dateKey: string) => void;
  onToast: (msg: string, actionLabel?: string, onAction?: () => void) => void;
}

const CATEGORY_COLORS: Record<
  string,
  { border: string; bgLight: string; bgDark: string; badge: string }
> = {
  fixed: {
    border: "border-[var(--border-color)]",
    bgLight: "bg-[#000000] text-[#F8F7F1]",
    bgDark: "dark:bg-[#16161B] dark:text-white dark:border-[#8052FF]",
    badge: "bg-[#C5FF41] text-black dark:bg-[#8052FF] dark:text-white",
  },
  planner: {
    border: "border-[var(--border-color)]",
    bgLight: "bg-[#EFEDE4] text-black",
    bgDark: "dark:bg-[#101012] dark:text-white dark:border-[#26262E]",
    badge: "bg-[#8052FF] text-white",
  },
  dsa: {
    border: "border-[var(--border-color)]",
    bgLight: "bg-[#F9B830]/25 text-black",
    bgDark: "dark:bg-[#FFB829]/12 dark:text-white dark:border-[#FFB829]/45",
    badge: "bg-[#F9B830] text-black",
  },
  academic: {
    border: "border-[var(--border-color)]",
    bgLight: "bg-[#FF4691]/18 text-black",
    bgDark: "dark:bg-[#FF1F7A]/12 dark:text-white dark:border-[#FF1F7A]/45",
    badge: "bg-[#FF4691] text-black dark:bg-[#FF1F7A] dark:text-white",
  },
  project: {
    border: "border-[var(--border-color)]",
    bgLight: "bg-[#9BE067]/30 text-black",
    bgDark: "dark:bg-[#9BE067]/12 dark:text-white dark:border-[#9BE067]/40",
    badge: "bg-[#9BE067] text-black",
  },
};

export default function SectionPlanner({
  activeDate,
  setActiveDate,
  onToast,
}: SectionPlannerProps) {
  const {
    tasks,
    settings,
    todayKey,
    addTask,
    editTask,
    deleteTask,
    restoreTask,
    toggleTaskComplete,
    getEffectiveScheduleForDate,
    addTimetableException,
    timetableExceptions,
    isDayCompleted,
    completeDay,
    reopenDay,
  } = usePlanora();

  const [viewMode, setViewMode] = useState<"day" | "week">("day");
  const [taskModal, setTaskModal] = useState<{ open: boolean; task: PlanRecord | null }>({
    open: false,
    task: null,
  });
  const [timetableOpen, setTimetableOpen] = useState(false);

  // Dragging (move or resize)
  const [dragState, setDragState] = useState<{
    id: string;
    mode: "move" | "resize";
    startY: number;
    origStart: number;
    origEnd: number;
  } | null>(null);

  // Live current-time marker
  const [tzClock, setTzClock] = useState(() => nowInTimezone(settings.timezone));
  useEffect(() => {
    setTzClock(nowInTimezone(settings.timezone));
    const timer = window.setInterval(() => setTzClock(nowInTimezone(settings.timezone)), 30000);
    return () => window.clearInterval(timer);
  }, [settings.timezone]);

  const effectiveSchedule = useMemo(
    () => getEffectiveScheduleForDate(activeDate),
    [getEffectiveScheduleForDate, activeDate]
  );

  const timedEvents = useMemo(
    () => effectiveSchedule.filter((e) => Boolean(e.startTime)),
    [effectiveSchedule]
  );

  const laidOutEvents = useMemo(
    () => computeOverlapLayout(timedEvents, DAY_START_HOUR * 60, DAY_END_HOUR * 60),
    [timedEvents]
  );

  const pendingTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status !== "completed" && (!t.startTime || t.date === activeDate)
      ),
    [tasks, activeDate]
  );

  const completedTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === "completed" && t.date === activeDate)
        .sort((a, b) => (b.completedAt || b.updatedAt || "").localeCompare(a.completedAt || a.updatedAt || "")),
    [tasks, activeDate]
  );

  const unscheduledForDay = useMemo(
    () => effectiveSchedule.filter((t) => !t.startTime),
    [effectiveSchedule]
  );

  const upcomingCommitments = useMemo(
    () =>
      tasks
        .filter((t) => t.date > activeDate && t.status !== "completed")
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "").localeCompare(b.startTime || ""))
        .slice(0, 8),
    [tasks, activeDate]
  );

  const isHolidayToday = useMemo(
    () => timetableExceptions.some((ex) => ex.date === activeDate && ex.type === "holiday"),
    [timetableExceptions, activeDate]
  );

  const weekDates = useMemo(() => getWeekDateKeys(activeDate), [activeDate]);
  const completedDay = isDayCompleted(activeDate);

  // Hold to Confirm state for Complete Day button
  const [holdState, setHoldState] = useState<"idle" | "pressed" | "confirmed">("idle");
  const holdTimerRef = useRef<number | null>(null);

  const startHold = () => {
    if (holdState !== "idle" || completedDay) return;
    setHoldState("pressed");
    holdTimerRef.current = window.setTimeout(() => {
      setHoldState("confirmed");
      completeDay(activeDate);
      onToast("Day completed. Unfinished items remain unfinished.");
    }, HOLD_THRESHOLD_MS);
  };

  const cancelHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldState("idle");
  };

  const getHoldButtonClasses = () => {
    if (completedDay) return "btn-secondary text-xs py-1.5";
    if (holdState === "idle") return "btn-secondary text-xs py-1.5 hover:bg-[#FF1F7A]/10 hover:border-[#FF1F7A]";
    if (holdState === "pressed") return "btn-secondary text-xs py-1.5 bg-[#FF1F7A]/15 border-[#FF1F7A] animate-pulse";
    if (holdState === "confirmed") return "btn-secondary text-xs py-1.5 bg-[#FF1F7A] text-white border-[#FF1F7A]";
    return "btn-secondary text-xs py-1.5";
  };

  // Drag & resize listener (15-minute snapping)
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!dragState) return;
    const onMove = (ev: MouseEvent) => {
      const dy = ev.clientY - dragState.startY;
      const rawDelta = Math.round(dy / PX_PER_MINUTE / 15) * 15;
      if (dragState.mode === "move") {
        const dur = dragState.origEnd - dragState.origStart;
        const nextStart = Math.max(
          DAY_START_HOUR * 60,
          Math.min(DAY_END_HOUR * 60 - dur, dragState.origStart + rawDelta)
        );
        editTask(dragState.id, {
          startTime: minutesToTime(nextStart),
          endTime: minutesToTime(nextStart + dur),
          durationMinutes: dur,
        });
      } else {
        const nextEnd = Math.max(
          dragState.origStart + 15,
          Math.min(DAY_END_HOUR * 60, dragState.origEnd + rawDelta)
        );
        editTask(dragState.id, {
          endTime: minutesToTime(nextEnd),
          durationMinutes: nextEnd - dragState.origStart,
        });
      }
    };
    const onUp = () => setDragState(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp, { once: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragState, editTask]);

  const handleSaveTask = (values: Partial<PlanRecord>, editing: PlanRecord | null) => {
    if (editing?.id) {
      editTask(editing.id, values);
      onToast("Entry updated.");
    } else {
      addTask(values);
      onToast("Entry added.");
    }
    setTaskModal({ open: false, task: null });
  };

  const handleDeleteTask = (task: PlanRecord) => {
    if (task.sourceTimetableId) {
      addTimetableException({
        date: activeDate,
        slotId: task.sourceTimetableId,
        type: "cancelled",
        note: "Cancelled from planner",
      });
      onToast(`Cancelled ${task.title} for ${formatDate(activeDate)}.`);
      return;
    }
    const removed = deleteTask(task.id);
    if (removed) {
      onToast("Deleted entry.", "Undo", () => {
        restoreTask(removed);
        onToast("Entry restored.");
      });
    }
  };

  const tomorrowKey = addDays(todayKey, 1);
  const hours = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR }, (_, i) => DAY_START_HOUR + i);
  const totalHeightPx = (DAY_END_HOUR - DAY_START_HOUR) * 60 * PX_PER_MINUTE;
  const nowMinutes = tzClock.hours * 60 + tzClock.minutes;
  const showNowLine =
    activeDate === todayKey &&
    nowMinutes >= DAY_START_HOUR * 60 &&
    nowMinutes <= DAY_END_HOUR * 60;
  const nowTopPx = (nowMinutes - DAY_START_HOUR * 60) * PX_PER_MINUTE;

  return (
    <div className="space-y-6">
      {/* Section Header & Date Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b-2 border-[var(--border-color)] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="font-mono text-xs uppercase tracking-widest px-2.5 py-0.5 rounded bg-[var(--text-primary)] text-[var(--text-inverse)] font-semibold">
              {activeDate === todayKey
                ? "Today"
                : activeDate === tomorrowKey
                ? "Tomorrow"
                : "Schedule"}
            </span>
            {isHolidayToday && (
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#F9B830] text-black font-semibold border border-black">
                Holiday
              </span>
            )}
            {completedDay && (
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#9BE067] text-black font-semibold border border-black">
                Day Completed
              </span>
            )}
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            {formatDateFull(activeDate)}
          </h1>
        </div>

        {/* Date navigation + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setActiveDate(addDays(activeDate, -1))}
              aria-label="Previous day"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-panel)]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDate(todayKey)}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                activeDate === todayKey ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] font-semibold" : "hover:bg-[var(--bg-panel)]"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setActiveDate(tomorrowKey)}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                activeDate === tomorrowKey ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] font-semibold" : "hover:bg-[var(--bg-panel)]"
              }`}
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => setActiveDate(addDays(activeDate, 1))}
              aria-label="Next day"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-panel)]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span className="material-symbols-outlined text-[16px] text-[var(--text-muted)]" aria-hidden="true">
              calendar_month
            </span>
            <input
              type="date"
              value={activeDate}
              onChange={(e) => {
                if (e.target.value) setActiveDate(e.target.value);
              }}
              aria-label="Jump to date"
              className="bg-transparent border-0 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
            />
          </label>

          {/* Day / Week toggle */}
          <div className="inline-flex items-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("day")}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                viewMode === "day"
                  ? "bg-[var(--text-primary)] text-[var(--text-inverse)] font-semibold"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                viewMode === "week"
                  ? "bg-[var(--text-primary)] text-[var(--text-inverse)] font-semibold"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Week
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTimetableOpen(true)}
            className="btn-secondary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">school</span>
            <span>Timetable</span>
          </button>

          <button
            type="button"
            onClick={() => setTaskModal({ open: true, task: null })}
            className="btn-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
            <span>Add Event</span>
          </button>
        </div>
      </div>

      {/* Main Split: Calendar (left 7 cols) + AI & Tasks Rail (right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Schedule Calendar */}
        <div className="lg:col-span-7 p-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-bold text-xl">
                {viewMode === "day" ? "Schedule" : "Week Schedule"}
              </h2>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {timedEvents.length} timed block{timedEvents.length === 1 ? "" : "s"} • Drag to move, bottom edge to resize
              </p>
            </div>
            <div className="flex items-center gap-2">
              {completedDay ? (
                <button
                  type="button"
                  onClick={() => {
                    reopenDay(activeDate);
                    onToast("Day reopened.");
                  }}
                  className="btn-secondary text-xs py-1.5"
                >
                  Reopen Day
                </button>
              ) : (
                <button
                  type="button"
                  onMouseDown={startHold}
                  onMouseUp={cancelHold}
                  onMouseLeave={cancelHold}
                  onTouchStart={startHold}
                  onTouchEnd={cancelHold}
                  className={getHoldButtonClasses()}
                >
                  Complete Day
                </button>
              )}
            </div>
          </div>

          {viewMode === "day" ? (
            <div className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] overflow-x-auto">
              <div
                ref={gridRef}
                className="relative min-w-[420px]"
                style={{ height: `${totalHeightPx}px` }}
              >
                {/* Hour rows */}
                {hours.map((h) => {
                  const top = (h - DAY_START_HOUR) * 60 * PX_PER_MINUTE;
                  return (
                    <div
                      key={h}
                      className="absolute inset-x-0 border-t border-[var(--border-subtle)] flex"
                      style={{ top: `${top}px`, height: `${60 * PX_PER_MINUTE}px` }}
                    >
                      <span className="w-16 shrink-0 pr-3 pt-1 text-right font-mono text-[11px] text-[var(--text-muted)] select-none">
                        {String(h).padStart(2, "0")}:00
                      </span>
                      <div
                        className="flex-1 border-l border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]/40 transition-colors cursor-pointer"
                        title={`Click to add at ${String(h).padStart(2, "0")}:00`}
                        onClick={() =>
                          setTaskModal({
                            open: true,
                            task: {
                              id: "",
                              category: "planner",
                              title: "",
                              date: activeDate,
                              startTime: `${String(h).padStart(2, "0")}:00`,
                              endTime: `${String(Math.min(23, h + 1)).padStart(2, "0")}:00`,
                              status: "pending",
                              priority: "medium",
                              createdAt: "",
                              updatedAt: "",
                            },
                          })
                        }
                      />
                    </div>
                  );
                })}

                {/* Current time indicator */}
                {showNowLine && (
                  <div
                    className="absolute left-16 right-0 z-20 pointer-events-none flex items-center"
                    style={{ top: `${nowTopPx}px` }}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF1F7A] -ml-1.5 shadow-[0_0_8px_#FF1F7A]" />
                    <div className="flex-1 h-[2px] bg-[#FF1F7A]" />
                  </div>
                )}

                {/* Timed Event Blocks */}
                <div className="absolute top-0 bottom-0 left-16 right-2 pointer-events-none">
                  {laidOutEvents.map(({ item, startMin, endMin, col, totalCols }) => {
                    const top = (startMin - DAY_START_HOUR * 60) * PX_PER_MINUTE;
                    const height = Math.max(28, (endMin - startMin) * PX_PER_MINUTE - 2);
                    const leftPct = (col / totalCols) * 100;
                    const widthPct = 100 / totalCols;
                    const styleKey = item.isFixed || item.isLocked ? "fixed" : item.category;
                    const palette = CATEGORY_COLORS[styleKey] || CATEGORY_COLORS.planner;
                    const isRecurringClass = Boolean(item.sourceTimetableId);

                    return (
                      <div
                        key={item.id}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          left: `calc(${leftPct}% + 4px)`,
                          width: `calc(${widthPct}% - 8px)`,
                        }}
                        className={`pointer-events-auto absolute rounded-xl border px-2.5 py-1.5 flex flex-col justify-between overflow-hidden group transition-shadow ${palette.border} ${palette.bgLight} ${palette.bgDark} ${
                          item.status === "completed" ? "opacity-60" : ""
                        }`}
                        onMouseDown={(e) => {
                          if (isRecurringClass || item.isLocked) return;
                          if ((e.target as HTMLElement).closest("button")) return;
                          e.preventDefault();
                          setDragState({
                            id: item.id,
                            mode: "move",
                            startY: e.clientY,
                            origStart: startMin,
                            origEnd: endMin,
                          });
                        }}
                      >
                        <div className="flex items-start justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!isRecurringClass && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTaskComplete(item.id);
                                }}
                                aria-label={item.status === "completed" ? "Mark pending" : "Mark complete"}
                                className="w-4 h-4 rounded-full border border-current flex items-center justify-center shrink-0 text-[10px]"
                              >
                                {item.status === "completed" ? "✓" : ""}
                              </button>
                            )}
                            <span
                              className={`text-xs font-semibold truncate ${
                                item.status === "completed" ? "line-through" : ""
                              }`}
                              title={item.title}
                            >
                              {item.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {(item.isFixed || item.isLocked) && (
                              <span
                                className={`font-mono text-[9px] px-1.5 py-0.2 rounded uppercase font-semibold ${palette.badge}`}
                              >
                                Fixed
                              </span>
                            )}
                            <div className="hidden group-hover:flex items-center gap-0.5">
                              {!isRecurringClass && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      editTask(item.id, {
                                        isLocked: !item.isLocked,
                                        isFixed: !item.isLocked,
                                      });
                                    }}
                                    title={item.isLocked ? "Unlock" : "Lock"}
                                    className="p-0.5 rounded hover:bg-black/15"
                                  >
                                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                      {item.isLocked ? "lock" : "lock_open"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTaskModal({ open: true, task: item });
                                    }}
                                    title="Edit"
                                    className="p-0.5 rounded hover:bg-black/15"
                                  >
                                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                      edit
                                    </span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTask(item);
                                }}
                                title={isRecurringClass ? "Cancel for this day" : "Delete"}
                                className="p-0.5 rounded hover:bg-[#FF4691]/30"
                              >
                                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                  {isRecurringClass ? "event_busy" : "delete"}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {height >= 42 && (
                          <div className="font-mono text-[10px] opacity-80 truncate">
                            {formatTime(item.startTime)} – {formatTime(item.endTime)}
                            {item.description ? ` • ${item.description}` : ""}
                          </div>
                        )}

                        {/* Bottom resize handle for non-locked tasks */}
                        {!isRecurringClass && !item.isLocked && (
                          <div
                            className="h-1.5 w-full cursor-ns-resize opacity-0 group-hover:opacity-60 bg-current/30 rounded-b"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setDragState({
                                id: item.id,
                                mode: "resize",
                                startY: e.clientY,
                                origStart: startMin,
                                origEnd: endMin,
                              });
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Week View — compact hourly columns */
            <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              <div className="min-w-[780px]">
                <div className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] border-b border-[var(--border-subtle)] sticky top-0 bg-[var(--bg-panel)] z-10">
                  <div className="p-2" />
                  {weekDates.map((dKey) => {
                    const dObj = new Date(`${dKey}T00:00:00`);
                    const isSelected = dKey === activeDate;
                    return (
                      <button
                        key={dKey}
                        type="button"
                        onClick={() => {
                          setActiveDate(dKey);
                          setViewMode("day");
                        }}
                        className={`p-2 text-center border-l border-[var(--border-subtle)] ${
                          isSelected ? "bg-[var(--bg-surface)]" : ""
                        }`}
                      >
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">
                          {WEEKDAY_NAMES[dObj.getDay()].slice(0, 3)}
                        </div>
                        <div
                          className={`font-mono text-sm font-semibold inline-flex items-center justify-center w-7 h-7 rounded-full ${
                            dKey === todayKey
                              ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)]"
                              : ""
                          }`}
                        >
                          {dObj.getDate()}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="relative" style={{ height: `${totalHeightPx * 0.55}px` }}>
                  {hours.map((h) => {
                    const top = (h - DAY_START_HOUR) * 60 * PX_PER_MINUTE * 0.55;
                    return (
                      <div
                        key={h}
                        className="absolute inset-x-0 grid grid-cols-[48px_repeat(7,minmax(0,1fr))] border-t border-[var(--border-subtle)]"
                        style={{ top: `${top}px`, height: `${60 * PX_PER_MINUTE * 0.55}px` }}
                      >
                        <span className="pr-1 pt-0.5 text-right font-mono text-[9px] text-[var(--text-muted)]">
                          {String(h).padStart(2, "0")}
                        </span>
                        {weekDates.map((dKey) => (
                          <div
                            key={`${dKey}-${h}`}
                            className="border-l border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]/50 cursor-pointer"
                            title={`Add at ${formatDate(dKey)} ${String(h).padStart(2, "0")}:00`}
                            onClick={() => {
                              setActiveDate(dKey);
                              setTaskModal({
                                open: true,
                                task: {
                                  id: "",
                                  category: "planner",
                                  title: "",
                                  date: dKey,
                                  startTime: `${String(h).padStart(2, "0")}:00`,
                                  endTime: `${String(Math.min(23, h + 1)).padStart(2, "0")}:00`,
                                  status: "pending",
                                  priority: "medium",
                                  createdAt: "",
                                  updatedAt: "",
                                },
                              });
                            }}
                          />
                        ))}
                      </div>
                    );
                  })}

                  {weekDates.map((dKey, dayIdx) => {
                    const dayItems = getEffectiveScheduleForDate(dKey).filter((e) => e.startTime);
                    return dayItems.map((ev) => {
                      const [sh, sm] = (ev.startTime || "00:00").split(":").map(Number);
                      const [eh, em] = (ev.endTime || minutesToTime(sh * 60 + sm + (ev.durationMinutes || 60)))
                        .split(":")
                        .map(Number);
                      const startMin = sh * 60 + sm;
                      const endMin = eh * 60 + em;
                      const top =
                        Math.max(0, startMin - DAY_START_HOUR * 60) * PX_PER_MINUTE * 0.55;
                      const height = Math.max(
                        14,
                        (endMin - startMin) * PX_PER_MINUTE * 0.55
                      );
                      const colLeft = `calc(48px + ((100% - 48px) / 7) * ${dayIdx})`;
                      const colWidth = `calc((100% - 48px) / 7 - 4px)`;
                      return (
                        <div
                          key={ev.id}
                          className={`absolute z-[5] rounded-md border px-1 py-0.5 overflow-hidden text-[9px] cursor-pointer ${
                            ev.isFixed
                              ? "bg-black text-white border-black dark:bg-[#16161B] dark:border-[#8052FF]"
                              : "bg-[var(--bg-surface)] border-[var(--border-color)]"
                          } ${ev.status === "completed" ? "opacity-55 line-through" : ""}`}
                          style={{
                            top: `${top}px`,
                            height: `${height}px`,
                            left: colLeft,
                            width: colWidth,
                            marginLeft: "2px",
                          }}
                          title={`${ev.title} ${ev.startTime || ""}–${ev.endTime || ""}`}
                          onClick={() => {
                            setActiveDate(dKey);
                            if (!ev.sourceTimetableId) {
                              setTaskModal({ open: true, task: ev });
                            } else {
                              setViewMode("day");
                            }
                          }}
                        >
                          <div className="font-mono opacity-70 truncate">
                            {formatTime(ev.startTime || "")}
                          </div>
                          <div className="font-medium truncate leading-tight">{ev.title}</div>
                        </div>
                      );
                    });
                  })}

                  {showNowLine && (
                    <div
                      className="absolute z-20 pointer-events-none border-t-2 border-[#FF1F7A]"
                      style={{
                        top: `${Math.max(0, nowMinutes - DAY_START_HOUR * 60) * PX_PER_MINUTE * 0.55}px`,
                        left: `calc(48px + ((100% - 48px) / 7) * ${Math.max(0, weekDates.indexOf(todayKey))})`,
                        width: `calc((100% - 48px) / 7)`,
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Unscheduled items for this day */}
          {unscheduledForDay.length > 0 && (
            <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] space-y-2">
              <h3 className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Flexible / Unscheduled for {formatDate(activeDate)}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unscheduledForDay.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(t.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1"
                    >
                      <span className="w-4 h-4 rounded-full border border-[var(--border-color)] flex items-center justify-center text-[10px] shrink-0">
                        {t.status === "completed" ? "✓" : ""}
                      </span>
                      <span
                        className={`text-xs font-medium truncate ${
                          t.status === "completed" ? "line-through text-[var(--text-muted)]" : ""
                        }`}
                      >
                        {t.title}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTaskModal({ open: true, task: t })}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                        title="Schedule or edit"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(t)}
                        className="text-[var(--text-muted)] hover:text-[#FF4691] p-1"
                        title="Delete"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Central AI Assistant + Pending Tasks + Upcoming Commitments */}
        <div className="lg:col-span-5 space-y-6">
          <CentralAIInput activeDate={activeDate} onToast={(m) => onToast(m)} />

          {/* Pending Tasks */}
          <div className="p-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Pending</h2>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {pendingTasks.length}
              </span>
            </div>
            {pendingTasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No pending tasks. Add one or tell the assistant.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {pendingTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(t.id)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      <span className="w-4 h-4 rounded-full border border-[var(--border-color)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate m-0">{t.title}</p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">
                          {formatDate(t.date)}
                          {t.startTime ? ` • ${formatTime(t.startTime)}` : ""}
                          {t.durationMinutes ? ` • ${t.durationMinutes}m` : ""}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskModal({ open: true, task: t })}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                      aria-label="Edit task"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Completed Tasks for active date */}
          <div className="p-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Completed</h2>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {completedTasks.length} on {formatDate(activeDate)}
              </span>
            </div>
            {completedTasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                Nothing completed for this date yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {completedTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(t.id)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                      title="Mark incomplete"
                    >
                      <span className="w-4 h-4 rounded-full border border-[var(--border-color)] bg-[var(--accent-primary)] text-[var(--accent-primary-text)] flex items-center justify-center text-[10px] shrink-0">
                        ✓
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate m-0 line-through opacity-80">
                          {t.title}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">
                          {t.category}
                          {t.startTime ? ` • ${formatTime(t.startTime)}` : ""}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskModal({ open: true, task: t })}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                      aria-label="Edit completed task"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Commitments */}
          <div className="p-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Upcoming</h2>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {upcomingCommitments.length} future
              </span>
            </div>
            {upcomingCommitments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No upcoming commitments scheduled after {formatDate(activeDate)}.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {upcomingCommitments.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveDate(item.date)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-xs font-medium truncate m-0">{item.title}</p>
                      <p className="font-mono text-[10px] text-[var(--text-muted)] m-0">
                        {formatDate(item.date)}
                        {item.startTime ? ` • ${formatTime(item.startTime)}` : ""}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(item)}
                      className="text-[var(--text-muted)] hover:text-[#FF4691] p-1"
                      aria-label="Delete upcoming commitment"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TaskModal
        open={taskModal.open}
        task={taskModal.task}
        initialDate={activeDate}
        onClose={() => setTaskModal({ open: false, task: null })}
        onSave={handleSaveTask}
      />

      <TimetableModal
        open={timetableOpen}
        activeDate={activeDate}
        onClose={() => setTimetableOpen(false)}
        onToast={(m) => onToast(m)}
      />
    </div>
  );
}

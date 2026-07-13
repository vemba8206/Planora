import { useEffect, useMemo, useState } from "react";
import { formatDate, fromDateKey, localDateKey } from "../utils/date";

function nextFourteenDates(anchorDateKey) {
  const start = fromDateKey(anchorDateKey);
  return Array.from({ length: 14 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return localDateKey(date);
  });
}

const milestoneColors = [
  "border-[#75c6d5] bg-[#d2edf1]/90 dark:border-pink-400/20 dark:bg-pink-400/10",
  "border-[#a7ebf2] bg-[#e0f5f5]/90 dark:border-violet-400/20 dark:bg-violet-400/10",
  "border-[#7cbfd5] bg-[#d9edf8]/90 dark:border-cyan-400/20 dark:bg-cyan-400/10",
  "border-[#83d3c9] bg-[#d8f0eb]/90 dark:border-teal-400/20 dark:bg-teal-400/10",
];

export default function WeeklyScheduler({
  currentDateKey,
  libraryTasks,
  milestones,
  onAddLibraryTask,
  onAddMilestone,
  onDeleteMilestone,
  tasks,
}) {
  const activeLibraryTasks = libraryTasks.filter((task) => task.active);
  const fallbackTask = activeLibraryTasks[0];
  const days = useMemo(() => nextFourteenDates(currentDateKey), [currentDateKey]);
  const [form, setForm] = useState({
    libraryTaskId: fallbackTask?.id || "",
    date: currentDateKey,
    target: "",
  });
  const [libraryTitle, setLibraryTitle] = useState("");
  const [openMilestoneId, setOpenMilestoneId] = useState(null);
  const taskMap = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const libraryMap = useMemo(
    () => new Map(libraryTasks.map((task) => [task.id, task])),
    [libraryTasks],
  );

  useEffect(() => {
    if (!form.libraryTaskId && fallbackTask?.id) {
      setForm((current) => ({ ...current, libraryTaskId: fallbackTask.id }));
    }
  }, [fallbackTask?.id, form.libraryTaskId]);

  function milestoneTitle(milestone) {
    return (
      libraryMap.get(milestone.libraryTaskId)?.title ||
      taskMap.get(milestone.taskId)?.title ||
      "Deleted task"
    );
  }

  function isMilestoneDone(milestone) {
    const title = libraryMap.get(milestone.libraryTaskId)?.title;
    return (
      milestone.completed ||
      taskMap.get(milestone.taskId)?.status === "completed" ||
      Boolean(title && tasks.some((task) => task.title === title && task.status === "completed"))
    );
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => {
      if (name !== "libraryTaskId") return { ...current, [name]: value };
      const nextTaskTitle = libraryMap.get(value)?.title || "";
      const currentTaskTitle = libraryMap.get(current.libraryTaskId)?.title || "";
      const shouldUseSelectedTitle = !current.target || current.target === currentTaskTitle;
      return {
        ...current,
        libraryTaskId: value,
        target: shouldUseSelectedTitle ? nextTaskTitle : current.target,
      };
    });
  }

  function submit(event) {
    event.preventDefault();
    const libraryTaskId = form.libraryTaskId || fallbackTask?.id || "";
    const libraryTask = libraryMap.get(libraryTaskId);
    const linkedDailyTask = tasks.find((task) => task.title === libraryTask?.title);
    const milestone = onAddMilestone({
      ...form,
      libraryTaskId,
      taskId: linkedDailyTask?.id || "",
      target: form.target || libraryTask?.title || "",
    });
    if (milestone) {
      setForm((current) => ({ ...current, libraryTaskId, target: "" }));
    }
  }

  function createLibraryTask() {
    const task = onAddLibraryTask(libraryTitle);
    if (!task) return;
    setForm((current) => ({
      ...current,
      libraryTaskId: task.id,
      target: current.target || task.title,
    }));
    setLibraryTitle("");
  }

  return (
    <section className="panel relative min-w-0 overflow-hidden p-5" data-animate-card>
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#26658c] via-[#54acbf] to-[#a7ebf2] dark:from-violet-500 dark:via-fuchsia-500 dark:to-[#ed2939]" />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#26658c] dark:text-fuchsia-400">
            Weekly Scheduler
          </p>
          <h2 className="mt-1 text-lg font-bold text-slate-950 dark:text-white">
            Next 14 days of dated targets
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pick a task, choose the date, and write what should be completed by then.
          </p>
        </div>
        <div className="flex min-w-0 gap-2">
          <input
            className="field w-44 py-2"
            onChange={(event) => setLibraryTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                createLibraryTask();
              }
            }}
            placeholder="New task"
            value={libraryTitle}
          />
          <button className="button-secondary px-3 py-2" onClick={createLibraryTask} type="button">
            Create Task
          </button>
        </div>
      </div>

      <form className="grid min-w-0 gap-3" onSubmit={submit}>
        <select
          className="field"
          disabled={!activeLibraryTasks.length}
          name="libraryTaskId"
          onChange={updateField}
          value={form.libraryTaskId || fallbackTask?.id || ""}
        >
          {activeLibraryTasks.length ? (
            activeLibraryTasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))
          ) : (
            <option value="">Create a library task first</option>
          )}
        </select>
        <input className="field" name="date" onChange={updateField} type="date" value={form.date} />
        <input
          className="field"
          name="target"
          onChange={updateField}
          placeholder="What will be finished?"
          required
          value={form.target}
        />
        <button className="button-primary whitespace-nowrap" disabled={!activeLibraryTasks.length} type="submit">
          Add target
        </button>
      </form>

      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
        {days.map((dateKey) => {
          const dayMilestones = milestones.filter((milestone) => milestone.date === dateKey);
          const selected = dateKey === form.date;
          return (
            <article
              className={`min-w-0 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-lg ${
                selected
                  ? "border-[#26658c] bg-[#c8e8ee]/85 shadow-[#26658c]/10 dark:border-fuchsia-400 dark:bg-fuchsia-500/10"
                  : "border-[#8aceda] bg-[#d7edf0]/75 dark:border-slate-800 dark:bg-[#171722]/80"
              }`}
              key={dateKey}
            >
              <button
                className="w-full truncate text-left text-xs font-semibold text-slate-500 dark:text-slate-400"
                onClick={() => setForm((current) => ({ ...current, date: dateKey }))}
                type="button"
              >
                {formatDate(dateKey).replace(/, \d{4}$/, "")}
              </button>
              <div className="mt-3 space-y-2">
                {dayMilestones.length ? (
                  dayMilestones.map((milestone, index) => (
                    <div
                      className={`relative min-w-0 rounded-xl border p-2 transition ${milestoneColors[index % milestoneColors.length]}`}
                      key={milestone.id}
                    >
                      <button
                        aria-expanded={openMilestoneId === milestone.id}
                        className="block w-full min-w-0 text-left"
                        onClick={() => setOpenMilestoneId((current) => current === milestone.id ? null : milestone.id)}
                        type="button"
                      >
                      <p className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                        {milestoneTitle(milestone)}
                      </p>
                      <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {milestone.target}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span
                          className={`text-[10px] ${
                            isMilestoneDone(milestone)
                              ? "text-emerald-500"
                              : "text-[#26658c] dark:text-fuchsia-400"
                          }`}
                        >
                          {isMilestoneDone(milestone) ? "Done" : "Target"}
                        </span>
                      </div>
                      </button>
                      {openMilestoneId === milestone.id && (
                        <div className="mt-2 flex items-center justify-between rounded-lg bg-[#c3e5ea]/85 px-2 py-1.5 text-[10px] shadow-sm dark:bg-[#171722]/90">
                          <span className="text-slate-500 dark:text-slate-300">Target actions</span>
                          <button
                            className="font-semibold text-[#26658c] transition hover:text-[#174969] dark:text-rose-400 dark:hover:text-rose-300"
                            onClick={() => {
                              onDeleteMilestone(milestone.id);
                              setOpenMilestoneId(null);
                            }}
                            type="button"
                          >
                            Delete target
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400">No target yet</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

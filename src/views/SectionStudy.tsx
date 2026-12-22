import { useMemo, useState } from "react";
import TaskModal from "../components/TaskModal";
import { usePlanora } from "../context/PlanoraContext";
import type { PlanRecord, RecordCategory } from "../types";
import { addDays, formatDate, getLastNDays } from "../utils/date.ts";

type StudyTab = "dsa" | "academic" | "project";

interface SectionStudyProps {
  onToast: (msg: string, actionLabel?: string, onAction?: () => void) => void;
}

export default function SectionStudy({ onToast }: SectionStudyProps) {
  const {
    tasks,
    subjects,
    projects,
    todayKey,
    addTask,
    editTask,
    deleteTask,
    restoreTask,
    addSubject,
    deleteSubject,
    addProject,
    updateProject,
    deleteProject,
  } = usePlanora();

  const [activeTab, setActiveTab] = useState<StudyTab>("dsa");
  const [modal, setModal] = useState<{ open: boolean; task: PlanRecord | null }>({
    open: false,
    task: null,
  });
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Inline create subject / project state
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectCode, setNewSubjectCode] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDeadline, setNewProjectDeadline] = useState("");
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const dsaEntries = useMemo(
    () =>
      tasks
        .filter((t) => t.category === "dsa")
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [tasks]
  );

  const academicEntries = useMemo(
    () =>
      tasks
        .filter((t) => t.category === "academic")
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [tasks]
  );

  const projectEntries = useMemo(
    () =>
      tasks
        .filter((t) => t.category === "project")
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [tasks]
  );

  // DSA derived statistics
  const totalDsaProblems = useMemo(
    () => dsaEntries.reduce((sum, e) => sum + (Number(e.problemsCount) || (e.problemNames?.length || 1)), 0),
    [dsaEntries]
  );
  const totalDsaMinutes = useMemo(
    () => dsaEntries.reduce((sum, e) => sum + (Number(e.durationMinutes) || 0), 0),
    [dsaEntries]
  );
  const activeDsaDays = useMemo(
    () => new Set(dsaEntries.map((e) => e.date)).size,
    [dsaEntries]
  );

  // 84-day (12 weeks) heatmap
  const heatmapDays = useMemo(() => {
    const days = getLastNDays(todayKey, 84);
    const countsByDay: Record<string, number> = {};
    for (const e of dsaEntries) {
      const c = Number(e.problemsCount) || (e.problemNames?.length || 1);
      countsByDay[e.date] = (countsByDay[e.date] || 0) + c;
    }
    return days.map((d) => ({ date: d, count: countsByDay[d] || 0 }));
  }, [dsaEntries, todayKey]);

  // 14-day bar chart
  const recent14Days = useMemo(() => {
    const days = getLastNDays(todayKey, 14);
    const byDay: Record<string, { problems: number; minutes: number }> = {};
    for (const e of dsaEntries) {
      if (!byDay[e.date]) byDay[e.date] = { problems: 0, minutes: 0 };
      byDay[e.date].problems += Number(e.problemsCount) || (e.problemNames?.length || 1);
      byDay[e.date].minutes += Number(e.durationMinutes) || 0;
    }
    const maxProblems = Math.max(1, ...days.map((d) => byDay[d]?.problems || 0));
    return days.map((d) => ({
      date: d,
      problems: byDay[d]?.problems || 0,
      minutes: byDay[d]?.minutes || 0,
      pct: Math.round(((byDay[d]?.problems || 0) / maxProblems) * 100),
    }));
  }, [dsaEntries, todayKey]);

  // Topic breakdown (strictly from logged topics)
  const topicCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of dsaEntries) {
      const count = Number(e.problemsCount) || (e.problemNames?.length || 1);
      for (const t of e.topics || []) {
        const clean = t.trim();
        if (clean) map[clean] = (map[clean] || 0) + count;
      }
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [dsaEntries]);

  const totalAcademicMinutes = useMemo(
    () => academicEntries.reduce((s, e) => s + (Number(e.durationMinutes) || 0), 0),
    [academicEntries]
  );

  const totalProjectMinutes = useMemo(
    () => projectEntries.reduce((s, e) => s + (Number(e.durationMinutes) || 0), 0),
    [projectEntries]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveEntry = (values: Partial<PlanRecord>, editing: PlanRecord | null) => {
    if (editing) {
      editTask(editing.id, values);
      onToast("Study record updated.");
    } else {
      addTask({ ...values, status: "completed" });
      onToast("Study record logged.");
    }
    setModal({ open: false, task: null });
  };

  const handleDeleteEntry = (id: string) => {
    const removed = deleteTask(id);
    if (removed) {
      onToast("Record deleted.", "Undo", () => {
        restoreTask(removed);
        onToast("Record restored.");
      });
    }
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    addSubject({ name: newSubjectName.trim(), code: newSubjectCode.trim() });
    setNewSubjectName("");
    setNewSubjectCode("");
    onToast("Subject added.");
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    addProject({
      name: newProjectName.trim(),
      deadline: newProjectDeadline || undefined,
      milestones: [],
    });
    setNewProjectName("");
    setNewProjectDeadline("");
    onToast("Project created.");
  };

  const handleAddMilestone = (projectId: string) => {
    const title = (milestoneInputs[projectId] || "").trim();
    if (!title) return;
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    updateProject(projectId, {
      milestones: [
        ...proj.milestones,
        { id: crypto.randomUUID(), title, completed: false },
      ],
    });
    setMilestoneInputs((prev) => ({ ...prev, [projectId]: "" }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[var(--border-color)] pb-5">
        <div>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            Study
          </h2>
          <p className="font-mono text-xs text-[var(--text-muted)] mt-1">
            Personal log for DSA practice, academics, and projects
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Internal switcher */}
          <div className="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-0.5">
            {(
              [
                { id: "dsa", label: "DSA", count: dsaEntries.length },
                { id: "academic", label: "Academics", count: academicEntries.length },
                { id: "project", label: "Projects", count: projectEntries.length },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  activeTab === t.id
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{t.label}</span>
                <span className="font-mono text-[10px] opacity-80">{t.count}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setModal({ open: true, task: null })}
            className="btn-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
            <span>Log Entry</span>
          </button>
        </div>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-card-lime p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider opacity-80">DSA Solved</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display font-extrabold text-4xl">{totalDsaProblems}</span>
            <span className="font-mono text-xs opacity-80">
              {totalDsaMinutes}m • {activeDsaDays}d active
            </span>
          </div>
        </div>

        <div className="p-card p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Academic Study
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display font-extrabold text-4xl">
              {(totalAcademicMinutes / 60).toFixed(1)}
              <span className="text-base font-mono font-normal ml-1">hrs</span>
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {subjects.length} subject{subjects.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="p-card p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Projects
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display font-extrabold text-4xl">
              {(totalProjectMinutes / 60).toFixed(1)}
              <span className="text-base font-mono font-normal ml-1">hrs</span>
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {projects.length} project{projects.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </div>

      {/* TAB 1: DSA */}
      {activeTab === "dsa" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Visualizations (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Consistency Heatmap */}
            <div className="p-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">Consistency (12 Weeks)</h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {addDays(todayKey, -83)} → {todayKey}
                </span>
              </div>
              <div className="grid grid-cols-12 sm:grid-cols-14 gap-1.5">
                {heatmapDays.map((cell) => {
                  let levelClass = "bg-[var(--bg-panel)] border-[var(--border-subtle)]";
                  if (cell.count >= 4) levelClass = "bg-[#8052FF] border-[#8052FF]";
                  else if (cell.count >= 2) levelClass = "bg-[#FF4691] border-[#FF4691]";
                  else if (cell.count >= 1) levelClass = "bg-[#9BE067] border-[#9BE067]";
                  return (
                    <div
                      key={cell.date}
                      title={`${formatDate(cell.date)}: ${cell.count} problem${cell.count === 1 ? "" : "s"}`}
                      className={`aspect-square rounded border ${levelClass}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* 14-day Bar Chart */}
            <div className="p-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">Last 14 Days</h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">Problems / day</span>
              </div>
              <div className="h-32 flex items-end gap-1.5 pt-4">
                {recent14Days.map((d) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-md transition-all"
                      style={{
                        height: `${Math.max(d.problems > 0 ? 12 : 4, d.pct)}%`,
                        backgroundColor:
                          d.problems > 0 ? "var(--accent-primary)" : "var(--border-subtle)",
                      }}
                      title={`${formatDate(d.date)}: ${d.problems} problems (${d.minutes}m)`}
                    />
                    <span className="font-mono text-[9px] text-[var(--text-muted)]">
                      {d.date.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Topic Breakdown */}
            <div className="p-card p-5 space-y-3">
              <h3 className="font-display font-bold text-lg">Topics Logged</h3>
              {topicCounts.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No topics logged yet. Topics appear here only from sessions you record.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topicCounts.map(([topic, count]) => {
                    const pct = Math.min(100, Math.round((count / Math.max(1, totalDsaProblems)) * 100));
                    return (
                      <div key={topic} className="space-y-1">
                        <div className="flex justify-between text-xs font-mono">
                          <span className="font-medium text-[var(--text-primary)]">{topic}</span>
                          <span className="text-[var(--text-muted)]">{count} solved</span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--bg-panel)] overflow-hidden border border-[var(--border-subtle)]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: "var(--accent-primary)" }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* DSA Journal (5 cols) */}
          <div className="lg:col-span-5 p-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg">Activity Journal</h3>
            {dsaEntries.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  No DSA practice logged yet. Log problems solved via &quot;+ Log Entry&quot; or tell the assistant.
                </p>
                <button
                  type="button"
                  onClick={() => setModal({ open: true, task: null })}
                  className="btn-secondary"
                >
                  Log DSA Practice
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {dsaEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm truncate">{entry.title}</h4>
                        <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">
                          {formatDate(entry.date)}
                          {entry.problemsCount ? ` • ${entry.problemsCount} problem${entry.problemsCount === 1 ? "" : "s"}` : ""}
                          {entry.durationMinutes ? ` • ${entry.durationMinutes} min` : ""}
                          {entry.difficulty ? ` • ${entry.difficulty}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setModal({ open: true, task: entry })}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          title="Edit"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(entry.id)}
                          className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                        </button>
                      </div>
                    </div>
                    {entry.problemNames && entry.problemNames.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {entry.problemNames.map((n, i) => (
                          <span
                            key={i}
                            className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                          >
                            {n}
                          </span>
                        ))}
                      </div>
                    )}
                    {entry.topics && entry.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {entry.topics.map((tp, i) => (
                          <span
                            key={i}
                            className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[var(--text-primary)]"
                          >
                            {tp}
                          </span>
                        ))}
                      </div>
                    )}
                    {entry.description && (
                      <p className="text-xs text-[var(--text-muted)] m-0">{entry.description}</p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACADEMICS */}
      {activeTab === "academic" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Subjects list + creator */}
          <div className="lg:col-span-5 p-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Your Subjects</h3>
            <form onSubmit={handleAddSubject} className="flex gap-2">
              <input
                className="p-input py-1.5 text-xs flex-1"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="Subject (e.g. DBMS)"
                required
              />
              <input
                className="p-input py-1.5 text-xs w-24"
                value={newSubjectCode}
                onChange={(e) => setNewSubjectCode(e.target.value)}
                placeholder="Code"
              />
              <button type="submit" className="btn-primary py-1.5 px-3">
                Add
              </button>
            </form>

            {subjects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No subjects created yet. Add your own subjects above.
              </p>
            ) : (
              <div className="space-y-2.5">
                {subjects.map((subj) => {
                  const logs = academicEntries.filter(
                    (e) =>
                      (e.subject || "").toLowerCase() === subj.name.toLowerCase() ||
                      e.title.toLowerCase().includes(subj.name.toLowerCase())
                  );
                  const mins = logs.reduce((s, l) => s + (Number(l.durationMinutes) || 0), 0);
                  const isOpen = expandedIds.has(subj.id);

                  return (
                    <div
                      key={subj.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleExpand(subj.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm truncate">{subj.name}</span>
                            {subj.code && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                                {subj.code}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                            {logs.length} session{logs.length === 1 ? "" : "s"} • {mins} min logged
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSubject(subj.id)}
                          className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                          title="Delete subject"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                        </button>
                      </div>

                      {isOpen && logs.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                          {logs.map((l) => (
                            <div key={l.id} className="text-xs flex justify-between gap-2">
                              <span className="truncate">{l.topic || l.title}</span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                                {formatDate(l.date)} • {l.durationMinutes || 0}m
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Academic Study Log */}
          <div className="lg:col-span-7 p-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg">Study Sessions</h3>
            {academicEntries.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  No academic study logged yet. Log what you studied manually or via the assistant.
                </p>
                <button
                  type="button"
                  onClick={() => setModal({ open: true, task: null })}
                  className="btn-secondary"
                >
                  Log Study Session
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {academicEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm truncate">{entry.title}</h4>
                        {entry.subject && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                            {entry.subject}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                        {formatDate(entry.date)}
                        {entry.durationMinutes ? ` • ${entry.durationMinutes} min` : ""}
                        {entry.topic ? ` • ${entry.topic}` : ""}
                      </p>
                      {entry.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1 m-0">{entry.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setModal({ open: true, task: entry })}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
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
        </div>
      )}

      {/* TAB 3: PROJECTS */}
      {activeTab === "project" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Projects & Milestones */}
          <div className="lg:col-span-6 p-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Projects</h3>
            <form onSubmit={handleAddProject} className="flex flex-wrap gap-2">
              <input
                className="p-input py-1.5 text-xs flex-1 min-w-[140px]"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="Project name"
                required
              />
              <input
                className="p-input py-1.5 text-xs w-36"
                type="date"
                value={newProjectDeadline}
                onChange={(e) => setNewProjectDeadline(e.target.value)}
                title="Optional deadline"
              />
              <button type="submit" className="btn-primary py-1.5 px-3">
                Create
              </button>
            </form>

            {projects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No projects created yet.
              </p>
            ) : (
              <div className="space-y-3">
                {projects.map((proj) => {
                  const logs = projectEntries.filter(
                    (e) =>
                      (e.projectName || "").toLowerCase() === proj.name.toLowerCase() ||
                      e.title.toLowerCase().includes(proj.name.toLowerCase())
                  );
                  const mins = logs.reduce((s, l) => s + (Number(l.durationMinutes) || 0), 0);
                  const isOpen = expandedIds.has(proj.id);

                  return (
                    <div
                      key={proj.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleExpand(proj.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <h4 className="font-semibold text-sm truncate">{proj.name}</h4>
                          <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">
                            {mins} min logged • {proj.milestones.filter((m) => m.completed).length}/
                            {proj.milestones.length} milestones
                            {proj.deadline ? ` • Due ${formatDate(proj.deadline)}` : ""}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProject(proj.id)}
                          className="p-1 text-[var(--text-muted)] hover:text-[#FF4691]"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                        </button>
                      </div>

                      {isOpen && (
                        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                          <div className="flex gap-2">
                            <input
                              className="p-input py-1 text-xs flex-1"
                              value={milestoneInputs[proj.id] || ""}
                              onChange={(e) =>
                                setMilestoneInputs((prev) => ({
                                  ...prev,
                                  [proj.id]: e.target.value,
                                }))
                              }
                              placeholder="Add milestone…"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddMilestone(proj.id)}
                              className="btn-secondary py-1 px-2.5 text-xs"
                            >
                              Add
                            </button>
                          </div>
                          {proj.milestones.map((m) => (
                            <label
                              key={m.id}
                              className="flex items-center gap-2 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={m.completed}
                                onChange={() =>
                                  updateProject(proj.id, {
                                    milestones: proj.milestones.map((ms) =>
                                      ms.id === m.id ? { ...ms, completed: !ms.completed } : ms
                                    ),
                                  })
                                }
                              />
                              <span className={m.completed ? "line-through text-[var(--text-muted)]" : ""}>
                                {m.title}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Project Work Log */}
          <div className="lg:col-span-6 p-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg">Work Log</h3>
            {projectEntries.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  No project work logged yet.
                </p>
                <button
                  type="button"
                  onClick={() => setModal({ open: true, task: null })}
                  className="btn-secondary"
                >
                  Log Project Work
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {projectEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm truncate">{entry.title}</h4>
                      <p className="font-mono text-[11px] text-[var(--text-muted)] m-0">
                        {formatDate(entry.date)}
                        {entry.projectName ? ` • ${entry.projectName}` : ""}
                        {entry.durationMinutes ? ` • ${entry.durationMinutes} min` : ""}
                      </p>
                      {entry.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1 m-0">{entry.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setModal({ open: true, task: entry })}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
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
        </div>
      )}

      <TaskModal
        open={modal.open}
        task={modal.task}
        initialDate={todayKey}
        initialCategory={activeTab as RecordCategory}
        onClose={() => setModal({ open: false, task: null })}
        onSave={handleSaveEntry}
      />
    </div>
  );
}

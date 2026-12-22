import { useEffect, useRef, useState } from "react";
import type { DifficultyLevel, PlanRecord, PriorityLevel, RecordCategory } from "../types";

const CATEGORIES: { value: RecordCategory; label: string; icon: string }[] = [
  { value: "planner", label: "Schedule", icon: "today" },
  { value: "dsa", label: "DSA", icon: "code" },
  { value: "academic", label: "Academic", icon: "school" },
  { value: "project", label: "Project", icon: "folder_open" },
];

interface TaskModalProps {
  open: boolean;
  task: PlanRecord | null;
  initialDate: string;
  initialCategory?: RecordCategory;
  onClose: () => void;
  onSave: (values: Partial<PlanRecord>, editing: PlanRecord | null) => void;
}

export default function TaskModal({
  open,
  task,
  initialDate,
  initialCategory = "planner",
  onClose,
  onSave,
}: TaskModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [category, setCategory] = useState<RecordCategory>(initialCategory);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [priority, setPriority] = useState<PriorityLevel>("medium");
  const [isLocked, setIsLocked] = useState(false);

  // Domain fields
  const [problemsCount, setProblemsCount] = useState("");
  const [problemNamesText, setProblemNamesText] = useState("");
  const [topicsText, setTopicsText] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel | "">("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [projectName, setProjectName] = useState("");
  const [milestone, setMilestone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCategory(task?.category || initialCategory);
    setTitle(task?.title || "");
    setDescription(task?.description || "");
    setDate(task?.date || initialDate);
    setStartTime(task?.startTime || "");
    setEndTime(task?.endTime || "");
    setDurationMinutes(task?.durationMinutes ? String(task.durationMinutes) : "");
    setPriority(task?.priority || "medium");
    setIsLocked(Boolean(task?.isLocked || task?.isFixed));
    setProblemsCount(task?.problemsCount ? String(task.problemsCount) : "");
    setProblemNamesText(task?.problemNames?.join(", ") || "");
    setTopicsText(task?.topics?.join(", ") || "");
    setDifficulty(task?.difficulty || "");
    setSubject(task?.subject || "");
    setTopic(task?.topic || "");
    setProjectName(task?.projectName || "");
    setMilestone(task?.milestone || "");
    setError("");
  }, [open, task, initialDate, initialCategory]);

  if (!open) return null;

  // Empty-id stubs from hour-slot clicks are create drafts, not edits
  const isEditing = Boolean(task?.id);

  const computedMinutes = () => {
    if (startTime && endTime) {
      const [sh, sm] = startTime.split(":").map(Number);
      const [eh, em] = endTime.split(":").map(Number);
      if (!Number.isNaN(sh) && !Number.isNaN(eh)) {
        const diff = eh * 60 + em - (sh * 60 + sm);
        if (diff > 0) return diff;
      }
    }
    return Number(durationMinutes) || 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Please enter a title.");
      return;
    }

    const payload: Partial<PlanRecord> = {
      category,
      title: trimmedTitle,
      description: description.trim(),
      date: date || initialDate,
      startTime: startTime || "",
      endTime: endTime || "",
      durationMinutes: computedMinutes(),
      priority,
      isLocked,
      isFixed: isLocked,
    };

    if (category === "dsa") {
      const names = problemNamesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const topics = topicsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      payload.problemsCount = Number(problemsCount) || (names.length > 0 ? names.length : 1);
      if (names.length) payload.problemNames = names;
      if (topics.length) payload.topics = topics;
      if (difficulty) payload.difficulty = difficulty;
    } else if (category === "academic") {
      if (subject.trim()) payload.subject = subject.trim();
      if (topic.trim()) payload.topic = topic.trim();
    } else if (category === "project") {
      if (projectName.trim()) payload.projectName = projectName.trim();
      if (milestone.trim()) payload.milestone = milestone.trim();
    }

    onSave(payload, isEditing ? task : null);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="task-modal-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-card w-[min(94vw,520px)] p-6">
        <div className="flex items-center justify-between mb-5">
          <h1 id="task-modal-heading" className="font-display font-bold text-xl">
            {isEditing ? "Edit Entry" : "New Entry"}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-panel)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {CATEGORIES.map((c) => {
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`py-2 px-2 rounded-xl text-xs font-medium border flex flex-col items-center gap-1 transition-colors ${
                    active
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] border-[var(--border-color)] font-semibold"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {c.icon}
                  </span>
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
              Title
            </label>
            <input
              className="p-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Meeting at 5 PM, Graph problems, DBMS Unit 2"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Date
              </label>
              <input className="p-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Start
              </label>
              <input
                className="p-input"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                End
              </label>
              <input
                className="p-input"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Duration (min)
              </label>
              <input
                className="p-input"
                type="number"
                min="0"
                value={startTime && endTime ? computedMinutes() : durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                disabled={Boolean(startTime && endTime)}
                placeholder="e.g. 60"
              />
            </div>
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Priority
              </label>
              <select
                className="p-input"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          {category === "planner" && (
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isLocked}
                onChange={(e) => setIsLocked(e.target.checked)}
                className="rounded"
              />
              <span>Lock commitment (fixed time — AI planning will protect this slot)</span>
            </label>
          )}

          {category === "dsa" && (
            <div className="p-card-soft p-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                    Problems count
                  </label>
                  <input
                    className="p-input"
                    type="number"
                    min="1"
                    value={problemsCount}
                    onChange={(e) => setProblemsCount(e.target.value)}
                    placeholder="1"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                    Difficulty (optional)
                  </label>
                  <select
                    className="p-input"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel | "")}
                  >
                    <option value="">Unspecified</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Problem names (optional, comma-separated)
                </label>
                <input
                  className="p-input"
                  value={problemNamesText}
                  onChange={(e) => setProblemNamesText(e.target.value)}
                  placeholder="e.g. Two Sum, Valid Anagram"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Topics (optional, comma-separated)
                </label>
                <input
                  className="p-input"
                  value={topicsText}
                  onChange={(e) => setTopicsText(e.target.value)}
                  placeholder="e.g. Graphs, Arrays"
                />
              </div>
            </div>
          )}

          {category === "academic" && (
            <div className="p-card-soft p-3 grid grid-cols-2 gap-3">
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Subject
                </label>
                <input
                  className="p-input"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. DBMS"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Topic / Unit
                </label>
                <input
                  className="p-input"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Normalization"
                />
              </div>
            </div>
          )}

          {category === "project" && (
            <div className="p-card-soft p-3 grid grid-cols-2 gap-3">
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Project
                </label>
                <input
                  className="p-input"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Planora"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">
                  Milestone / Work done
                </label>
                <input
                  className="p-input"
                  value={milestone}
                  onChange={(e) => setMilestone(e.target.value)}
                  placeholder="e.g. Backend API"
                />
              </div>
            </div>
          )}

          <div>
            <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
              Notes (optional)
            </label>
            <textarea
              className="p-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional details"
            />
          </div>

          {error && <p className="text-xs font-mono text-[#FF4691]">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {task ? "Save changes" : "Add entry"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

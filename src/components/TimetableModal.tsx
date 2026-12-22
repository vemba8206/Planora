import { useEffect, useRef, useState } from "react";
import { parseTimetableFile } from "../api/llm.ts";
import { usePlanora } from "../context/PlanoraContext";
import type { TimetableSlot } from "../types";
import { formatDate, formatTime, WEEKDAY_FULL, WEEKDAY_NAMES } from "../utils/date.ts";

interface TimetableModalProps {
  open: boolean;
  activeDate: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type DraftSlot = Omit<TimetableSlot, "id">;

export default function TimetableModal({
  open,
  activeDate,
  onClose,
  onToast,
}: TimetableModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    timetableSlots,
    timetableExceptions,
    setTimetableSlotsBulk,
    addTimetableSlot,
    deleteTimetableSlot,
    addTimetableException,
    removeTimetableException,
  } = usePlanora();

  const [tab, setTab] = useState<"upload" | "schedule" | "exceptions">("schedule");
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [previewSlots, setPreviewSlots] = useState<DraftSlot[]>([]);
  const [replaceMode, setReplaceMode] = useState(false);

  // Manual slot form
  const [className, setClassName] = useState("");
  const [code, setCode] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [location, setLocation] = useState("");

  // Exception form
  const [exDate, setExDate] = useState(activeDate);
  const [exType, setExType] = useState<"holiday" | "cancelled">("holiday");
  const [exSlotId, setExSlotId] = useState("");
  const [exNote, setExNote] = useState("");

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  useEffect(() => {
    if (open) setExDate(activeDate);
  }, [open, activeDate]);

  if (!open) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setParseNote(null);
    setIsParsing(true);

    try {
      const res = await parseTimetableFile(file);
      const slots: DraftSlot[] = (res.slots || []).map((s: any) => ({
        className: String(s.className || "Class").trim(),
        code: String(s.code || "").trim(),
        dayOfWeek: Number(s.dayOfWeek ?? 1),
        startTime: String(s.startTime || "09:00").slice(0, 5),
        endTime: String(s.endTime || "10:00").slice(0, 5),
        location: String(s.location || "").trim(),
        instructor: String(s.instructor || "").trim(),
      }));
      setPreviewSlots(slots);
      setParseNote(res.notes || `Extracted ${slots.length} class slots. Review before saving.`);
      setTab("upload");
    } catch (err: any) {
      setParseError(err?.message || "Failed to parse timetable file.");
    } finally {
      setIsParsing(false);
      e.target.value = "";
    }
  };

  const savePreviewSlots = () => {
    if (!previewSlots.length) return;
    setTimetableSlotsBulk(previewSlots, replaceMode);
    onToast(`Saved ${previewSlots.length} recurring timetable class${previewSlots.length === 1 ? "" : "es"}.`);
    setPreviewSlots([]);
    setTab("schedule");
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    addTimetableSlot({
      className: className.trim(),
      code: code.trim(),
      dayOfWeek: Number(dayOfWeek),
      startTime,
      endTime,
      location: location.trim(),
    });
    setClassName("");
    setCode("");
    setLocation("");
    onToast("Class added to timetable.");
  };

  const handleAddException = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exDate) return;
    if (exType === "cancelled" && !exSlotId) return;
    addTimetableException({
      date: exDate,
      type: exType,
      slotId: exType === "cancelled" ? exSlotId : undefined,
      note: exNote.trim() || (exType === "holiday" ? "Holiday" : "Cancelled"),
    });
    setExNote("");
    onToast(exType === "holiday" ? "Marked date as holiday." : "Class cancelled for date.");
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="timetable-modal-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-card w-[min(95vw,760px)] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 id="timetable-modal-heading" className="font-display font-bold text-xl">
              College Timetable
            </h1>
            <p className="font-mono text-xs text-[var(--text-muted)] mt-0.5">
              Recurring classes act as fixed constraints when planning your days.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close timetable modal"
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-panel)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
          {[
            { id: "schedule", label: `Weekly Classes (${timetableSlots.length})`, icon: "calendar_view_week" },
            { id: "upload", label: "Upload Image / PDF / Sheet", icon: "upload_file" },
            { id: "exceptions", label: `Holidays & Cancellations (${timetableExceptions.length})`, icon: "event_busy" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                tab === t.id
                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-text)] border-[var(--border-color)] font-semibold"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Tab: Upload */}
        {tab === "upload" && (
          <div className="space-y-4">
            <label className="block p-6 rounded-2xl border-2 border-dashed border-[var(--border-color)] bg-[var(--bg-panel)] text-center cursor-pointer hover:opacity-90 transition-opacity">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.csv,.xlsx,image/*,application/pdf"
                onChange={handleFileUpload}
                className="sr-only"
                disabled={isParsing}
              />
              <span className="material-symbols-outlined text-3xl mb-2 block text-[var(--text-primary)]" aria-hidden="true">
                upload_file
              </span>
              <p className="text-sm font-medium">
                {isParsing ? "Extracting timetable classes…" : "Choose timetable image, PDF, CSV, or XLSX"}
              </p>
              <p className="font-mono text-[11px] text-[var(--text-muted)] mt-1">
                Extracts class names, weekdays, start/end times into an editable preview before saving.
              </p>
            </label>

            {parseError && (
              <div className="p-3 rounded-xl border border-[#FF4691] bg-[#FF4691]/10 text-xs font-mono text-[#FF4691]">
                {parseError}
              </div>
            )}

            {parseNote && (
              <p className="text-xs font-mono text-[var(--text-muted)]">{parseNote}</p>
            )}

            {previewSlots.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold">Editable Preview</span>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={replaceMode}
                      onChange={(e) => setReplaceMode(e.target.checked)}
                    />
                    <span>Replace existing timetable</span>
                  </label>
                </div>

                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {previewSlots.map((slot, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
                    >
                      <select
                        value={slot.dayOfWeek}
                        onChange={(e) => {
                          const next = [...previewSlots];
                          next[idx] = { ...next[idx], dayOfWeek: Number(e.target.value) };
                          setPreviewSlots(next);
                        }}
                        className="p-input py-1 text-xs sm:col-span-2"
                      >
                        {WEEKDAY_NAMES.map((d, di) => (
                          <option key={d} value={di}>{d}</option>
                        ))}
                      </select>
                      <input
                        type="time"
                        value={slot.startTime}
                        onChange={(e) => {
                          const next = [...previewSlots];
                          next[idx] = { ...next[idx], startTime: e.target.value };
                          setPreviewSlots(next);
                        }}
                        className="p-input py-1 text-xs font-mono sm:col-span-2"
                      />
                      <input
                        type="time"
                        value={slot.endTime}
                        onChange={(e) => {
                          const next = [...previewSlots];
                          next[idx] = { ...next[idx], endTime: e.target.value };
                          setPreviewSlots(next);
                        }}
                        className="p-input py-1 text-xs font-mono sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={slot.code || ""}
                        onChange={(e) => {
                          const next = [...previewSlots];
                          next[idx] = { ...next[idx], code: e.target.value };
                          setPreviewSlots(next);
                        }}
                        placeholder="Code"
                        className="p-input py-1 text-xs sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={slot.className}
                        onChange={(e) => {
                          const next = [...previewSlots];
                          next[idx] = { ...next[idx], className: e.target.value };
                          setPreviewSlots(next);
                        }}
                        placeholder="Class name"
                        className="p-input py-1 text-xs sm:col-span-3"
                      />
                      <button
                        type="button"
                        onClick={() => setPreviewSlots((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-[#FF4691] hover:underline sm:col-span-1 text-right"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setPreviewSlots([])} className="btn-secondary">
                    Discard Preview
                  </button>
                  <button type="button" onClick={savePreviewSlots} className="btn-primary">
                    Save {previewSlots.length} Classes
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab: Schedule */}
        {tab === "schedule" && (
          <div className="space-y-4">
            <form onSubmit={handleManualAdd} className="p-card-soft p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Class name</label>
                <input
                  className="p-input py-1.5 text-xs"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Operating Systems"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Code</label>
                <input
                  className="p-input py-1.5 text-xs"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="CS-301"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Day</label>
                <select
                  className="p-input py-1.5 text-xs"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                >
                  {WEEKDAY_FULL.map((d, i) => (
                    <option key={d} value={i}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Start</label>
                <input
                  className="p-input py-1.5 text-xs font-mono"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">End</label>
                <input
                  className="p-input py-1.5 text-xs font-mono"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-1">
                <button type="submit" className="btn-primary w-full py-1.5 px-2">
                  Add
                </button>
              </div>
            </form>

            {timetableSlots.length === 0 ? (
              <p className="text-center py-8 text-xs font-mono text-[var(--text-muted)]">
                No college classes saved yet. Add manually above or upload a timetable file.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
                  const daySlots = timetableSlots
                    .filter((s) => s.dayOfWeek === dayIdx)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));
                  if (daySlots.length === 0) return null;
                  return (
                    <div key={dayIdx} className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                      <h3 className="font-mono text-xs font-semibold uppercase tracking-wider mb-2">
                        {WEEKDAY_FULL[dayIdx]}
                      </h3>
                      <div className="space-y-1.5">
                        {daySlots.map((slot) => (
                          <div
                            key={slot.id}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                          >
                            <span className="font-mono text-[var(--text-muted)] shrink-0">
                              {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
                            </span>
                            <span className="font-medium flex-1 truncate">
                              {slot.code ? `${slot.code}: ` : ""}
                              {slot.className}
                            </span>
                            {slot.location && (
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">{slot.location}</span>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(slot.id)}
                              className="text-[var(--text-muted)] hover:text-[#FF4691]"
                              aria-label={`Delete ${slot.className}`}
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab: Holidays & Cancellations */}
        {tab === "exceptions" && (
          <div className="space-y-4">
            <form onSubmit={handleAddException} className="p-card-soft p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Date</label>
                <input
                  className="p-input py-1.5 text-xs"
                  type="date"
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Type</label>
                <select
                  className="p-input py-1.5 text-xs"
                  value={exType}
                  onChange={(e) => setExType(e.target.value as "holiday" | "cancelled")}
                >
                  <option value="holiday">Full Day Holiday</option>
                  <option value="cancelled">Cancel One Class</option>
                </select>
              </div>
              {exType === "cancelled" && (
                <div className="sm:col-span-3">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Class</label>
                  <select
                    className="p-input py-1.5 text-xs"
                    value={exSlotId}
                    onChange={(e) => setExSlotId(e.target.value)}
                    required
                  >
                    <option value="">Select class…</option>
                    {timetableSlots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {WEEKDAY_NAMES[s.dayOfWeek]} {s.startTime} — {s.className}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={exType === "cancelled" ? "sm:col-span-2" : "sm:col-span-5"}>
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)] block mb-1">Note</label>
                <input
                  className="p-input py-1.5 text-xs"
                  value={exNote}
                  onChange={(e) => setExNote(e.target.value)}
                  placeholder="Optional reason"
                />
              </div>
              <div className="sm:col-span-1">
                <button type="submit" className="btn-primary w-full py-1.5 px-2">
                  Save
                </button>
              </div>
            </form>

            {timetableExceptions.length === 0 ? (
              <p className="text-center py-6 text-xs font-mono text-[var(--text-muted)]">
                No holidays or cancelled classes logged.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {timetableExceptions.map((ex) => {
                  const slot = timetableSlots.find((s) => s.id === ex.slotId);
                  return (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-xs"
                    >
                      <span className="font-mono font-semibold">{formatDate(ex.date)}</span>
                      <span className="px-2 py-0.5 rounded-full font-mono text-[10px] border border-[var(--border-subtle)]">
                        {ex.type === "holiday" ? "Holiday" : `Cancelled: ${slot?.className || "Class"}`}
                      </span>
                      <span className="text-[var(--text-muted)] flex-1 truncate">{ex.note}</span>
                      <button
                        type="button"
                        onClick={() => removeTimetableException(ex.id)}
                        className="text-[var(--text-muted)] hover:text-[#FF4691]"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

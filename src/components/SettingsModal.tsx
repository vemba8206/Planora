import { useEffect, useRef, useState } from "react";
import { checkBackendHealth } from "../api/llm.ts";
import { usePlanora } from "../context/PlanoraContext";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenTimetable: () => void;
  onToast: (msg: string) => void;
}

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Singapore",
];

export default function SettingsModal({
  open,
  onClose,
  onOpenTimetable,
  onToast,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    settings,
    updateSettings,
    preferences,
    deletePreference,
    clearAllData,
    theme,
    toggleTheme,
  } = usePlanora();

  const [calorieGoal, setCalorieGoal] = useState(String(settings.calorieGoal || 2200));
  const [timezone, setTimezone] = useState(settings.timezone || "Asia/Kolkata");
  const [eraseStage, setEraseStage] = useState<0 | 1>(0);
  const [erasePhrase, setErasePhrase] = useState("");
  const [backendStatus, setBackendStatus] = useState<{ status: string; active_provider?: string | null } | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCalorieGoal(String(settings.calorieGoal || 2200));
    setTimezone(settings.timezone || "Asia/Kolkata");
    setEraseStage(0);
    setErasePhrase("");
    checkBackendHealth().then(setBackendStatus);
  }, [open, settings.calorieGoal, settings.timezone]);

  if (!open) return null;

  const savePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      timezone,
      calorieGoal: Math.max(0, Number(calorieGoal) || 0),
    });
    onToast("Settings saved.");
    onClose();
  };

  const handleEraseAll = async () => {
    if (erasePhrase.trim().toUpperCase() !== "ERASE") return;
    await clearAllData();
    setEraseStage(0);
    setErasePhrase("");
    onToast("All data erased.");
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="p-card w-[min(94vw,540px)] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 id="settings-modal-title" className="font-display font-bold text-xl">
            Settings &amp; Memory
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-panel)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <form onSubmit={savePreferences} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Timezone
              </label>
              <select
                className="p-input"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Daily Calorie Goal (kcal)
              </label>
              <input
                className="p-input font-mono"
                type="number"
                min="0"
                value={calorieGoal}
                onChange={(e) => setCalorieGoal(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-card-soft p-3.5">
            <div>
              <p className="text-xs font-semibold">Appearance</p>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {theme === "light" ? "Editorial Cream & Neon Lime" : "Obsidian Neon"}
              </p>
            </div>
            <button type="button" onClick={toggleTheme} className="btn-secondary">
              Switch to {theme === "light" ? "Dark" : "Light"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-card-soft p-3.5">
            <div>
              <p className="text-xs font-semibold">College Timetable</p>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                Upload schedule, edit classes, or mark holidays
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTimetable();
              }}
              className="btn-secondary"
            >
              Manage Timetable
            </button>
          </div>

          {/* Saved preferences / memory */}
          <div className="space-y-2">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Remembered Preferences ({preferences.length})
            </h2>
            {preferences.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No preferences saved yet. Tell the assistant things like &quot;No meetings after 7 PM&quot; and it will remember.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {preferences.map((pref) => (
                  <div
                    key={pref.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-xs"
                  >
                    <span className="truncate">{pref.value}</span>
                    <button
                      type="button"
                      onClick={() => deletePreference(pref.id)}
                      className="text-[var(--text-muted)] hover:text-[#FF4691] shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Backend status */}
          <div className="p-card-soft p-3 flex items-center justify-between text-xs font-mono">
            <span className="text-[var(--text-muted)]">AI Backend</span>
            <span>
              {backendStatus?.status === "ok"
                ? backendStatus.active_provider
                  ? `Connected (${backendStatus.active_provider})`
                  : "Connected (no provider key configured)"
                : "Unavailable"}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Settings
            </button>
          </div>
        </form>

        {/* Protected Erase All Data */}
        <div className="pt-4 border-t border-[var(--border-subtle)]">
          {eraseStage === 0 ? (
            <button
              type="button"
              onClick={() => setEraseStage(1)}
              className="font-mono text-xs text-[#FF4691] hover:underline flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete_forever</span>
              <span>Erase All Data…</span>
            </button>
          ) : (
            <div className="p-4 rounded-2xl border-2 border-[#FF4691] bg-[#FF4691]/10 space-y-3">
              <p className="text-xs font-semibold">
                Confirm irreversible deletion
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                This permanently deletes all schedule items, timetable classes, study logs, meals, workouts, walking records, and saved preferences. Type <code className="font-mono font-bold">ERASE</code> to confirm.
              </p>
              <input
                className="p-input text-xs font-mono"
                value={erasePhrase}
                onChange={(e) => setErasePhrase(e.target.value)}
                placeholder="Type ERASE"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEraseStage(0);
                    setErasePhrase("");
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={erasePhrase.trim().toUpperCase() !== "ERASE"}
                  onClick={handleEraseAll}
                  className="btn-danger"
                >
                  Erase Everything
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

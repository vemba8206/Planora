import { useState } from "react";
import CentralAIInput from "./CentralAIInput";

interface FloatingQuickInputProps {
  visible: boolean;
  activeDate: string;
  onToast: (msg: string) => void;
}

/**
 * Compact floating quick-entry control available while scrolling through Study, Health, or History.
 * Connects directly to the same single CentralAIInput pipeline.
 */
export default function FloatingQuickInput({
  visible,
  activeDate,
  onToast,
}: FloatingQuickInputProps) {
  const [open, setOpen] = useState(false);

  if (!visible) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 max-w-[min(92vw,440px)]">
      {open && (
        <div className="w-full shadow-2xl rounded-3xl">
          <div className="flex justify-end mb-1.5">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-secondary text-xs px-3 py-1 rounded-full"
              aria-label="Close quick assistant"
            >
              Close
            </button>
          </div>
          <CentralAIInput activeDate={activeDate} onToast={onToast} compact />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn-primary rounded-full px-4 py-2.5 shadow-xl"
        aria-expanded={open}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          {open ? "close" : "auto_awesome"}
        </span>
        <span>{open ? "Hide" : "Quick Log / Ask"}</span>
      </button>
    </div>
  );
}

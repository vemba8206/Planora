export default function Toast({
  message,
  actionLabel,
  onAction,
  onDismiss,
}: {
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}) {
  if (!message) return null;

  return (
    <div
      className="fixed bottom-5 left-5 z-50 flex items-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-dark-panel)] text-white px-4 py-2.5 text-xs shadow-2xl max-w-[90vw]"
      role="status"
      aria-live="polite"
    >
      <span className="font-medium">{message}</span>
      {onAction && actionLabel && (
        <button
          type="button"
          className="font-mono font-semibold underline"
          style={{ color: "var(--accent-primary)" }}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        className="w-5 h-5 rounded-full flex items-center justify-center text-white/70 hover:text-white"
        onClick={onDismiss}
      >
        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );
}

interface EmptyStateProps {
  icon?: string;
  title: string;
  desc?: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export default function EmptyState({
  icon,
  title,
  desc,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon && (
        <div className="empty-state__icon" aria-hidden="true">
          <span className="material-symbols-outlined text-[32px]" style={{ fontVariationSettings: "'FILL' 0" }}>
            {icon}
          </span>
        </div>
      )}
      <h3 className="empty-state__title">{title}</h3>
      {desc && <p className="empty-state__desc">{desc}</p>}
      <div className="flex gap-3">
        {primaryLabel && onPrimary && (
          <button type="button" className="btn-primary shrink-0" onClick={onPrimary}>
            {primaryLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button type="button" className="btn-secondary shrink-0" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

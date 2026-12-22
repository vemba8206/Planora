export default function Header({ savedAt, onOpenMenu }) {
  return (
    <header className="mb-7">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            aria-label="Open navigation"
            className="button-secondary px-3 lg:hidden"
            onClick={onOpenMenu}
            type="button"
          >
            Menu
          </button>
          <div>
            <h2 className="text-2xl font-bold text-slate-950 dark:text-white">Dashboard</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {savedAt ? `Auto-saved ${new Date(savedAt).toLocaleTimeString()}` : "Ready to plan"}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

export default function Sidebar({ stats, theme, onToggleTheme, mobileOpen, onClose }) {
  return (
    <>
      {mobileOpen && (
        <button
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-[#15141f]/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          type="button"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-20 flex-col items-center border-r border-[#7bc5d5] bg-[#cde9ed]/92 px-3 py-5 shadow-2xl shadow-[#26658c]/10 backdrop-blur-xl transition-transform dark:border-[#2a3843] dark:bg-[#181721]/95 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#26658c] via-[#54acbf] to-[#26658c] text-xl font-bold text-white shadow-lg shadow-[#26658c]/25 dark:from-[#ff096c] dark:via-[#f2088a] dark:to-[#ed2939] dark:shadow-fuchsia-500/25">
          P
        </div>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Planora
        </p>

        <div className="mt-8 grid h-14 w-14 place-items-center rounded-2xl border border-[#7bc5d5] bg-[#bfe3ea]/80 text-center dark:border-[#2a3843] dark:bg-white/5">
          <div>
            <p className="text-xl font-bold leading-none text-slate-950 dark:text-white">{stats.today}</p>
            <p className="mt-1 text-[9px] uppercase text-slate-400">Today</p>
          </div>
        </div>

        <div className="mt-auto flex flex-col items-center gap-3">
          <button
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="grid h-11 w-11 place-items-center rounded-2xl border border-[#7bc5d5] bg-[#bfe3ea]/85 text-sm font-bold text-[#26658c] shadow-sm transition hover:-translate-y-0.5 hover:border-[#26658c] hover:bg-[#a7d9e4] dark:border-[#2a3843] dark:bg-white/5 dark:text-fuchsia-200 dark:hover:border-fuchsia-400 dark:hover:bg-white/10"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            type="button"
          >
            {theme === "dark" ? "L" : "D"}
          </button>
        </div>
      </aside>
    </>
  );
}

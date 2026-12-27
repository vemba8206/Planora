import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import type { Theme } from "../types";

export interface NavDestination {
  id: "planner" | "study" | "health" | "history";
  label: string;
}

export const NAV_ITEMS: NavDestination[] = [
  { id: "planner", label: "Planner" },
  { id: "study", label: "Study" },
  { id: "health", label: "Health" },
  { id: "history", label: "History" },
];

interface NavigationDockProps {
  activeSection: string;
  onNavigate: (id: string) => void;
  theme: Theme;
  onThemeToggle: () => void;
  onOpenSettings: () => void;
}

export default function NavigationDock({
  activeSection,
  onNavigate,
  theme,
  onThemeToggle,
  onOpenSettings,
}: NavigationDockProps) {
  const activePillRef = useRef<HTMLDivElement>(null);
  const navRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());

  // Tap Pill Glide animation
  useEffect(() => {
    if (!activePillRef.current) return;

    const activeElement = navRefs.current.get(activeSection);
    if (!activeElement) return;

    const rect = activeElement.getBoundingClientRect();
    const parentRect = activeElement.parentElement?.getBoundingClientRect();
    if (!parentRect) return;

    gsap.killTweensOf(activePillRef.current);
    gsap.set(activePillRef.current, {
      width: rect.width,
      height: rect.height,
      x: rect.left - parentRect.left,
      y: rect.top - parentRect.top,
    });
    gsap.to(activePillRef.current, {
      duration: 0.35,
      ease: "power2.out",
      opacity: 1,
      scale: 1,
    });
  }, [activeSection]);

  return (
    <header className="sticky top-3 z-40 w-full max-w-[var(--max-width)] mx-auto px-4 sm:px-6 lg:px-8 pt-3 pointer-events-none">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-4 rounded-full px-3 py-2 border transition-colors overflow-hidden"
        style={{
          backgroundColor: "var(--nav-bg)",
          borderColor: "var(--nav-border)",
          boxShadow:
            theme === "dark"
              ? "inset 0 1px 0 0 rgba(255,255,255,0.09), 0 12px 32px -8px rgba(0,0,0,0.7)"
              : "4px 4px 0px #C5FF41",
        }}
      >
        {/* Brand mark */}
        <a
          href="#planner"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("planner");
          }}
          className="flex items-center gap-2 pl-1 pr-2 shrink-0 focus-ring rounded-full"
        >
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: theme === "dark" ? "#FF1F7A" : "#C5FF41",
              color: theme === "dark" ? "#FFFFFF" : "#000000",
              boxShadow: theme === "dark" ? "0 0 14px rgba(255,31,122,0.5)" : "none",
            }}
            aria-hidden="true"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
              <circle cx="12" cy="12" r="8.5" strokeDasharray="4 3" />
            </svg>
          </span>
          <span className="font-display font-bold text-sm tracking-tight text-white hidden sm:inline">
            Planora
          </span>
        </a>

        {/* Four primary destinations */}
        <div className="nav-dock-links flex items-center gap-1 overflow-x-auto no-scrollbar relative">
          {/* Active pill indicator */}
          <div
            ref={activePillRef}
            className="absolute top-0 left-0 rounded-full pointer-events-none transition-opacity"
            style={{
              backgroundColor: theme === "dark" ? "rgba(128,82,255,0.25)" : "rgba(197,255,65,0.4)",
              backdropFilter: "blur(8px)",
              border: `1px solid ${theme === "dark" ? "rgba(128,82,255,0.5)" : "rgba(197,255,65,0.6)"}`,
              boxShadow: theme === "dark" ? "0 0 20px rgba(128,82,255,0.3)" : "none",
            }}
          />
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                ref={(el) => {
                  if (el) navRefs.current.set(item.id, el);
                  else navRefs.current.delete(item.id);
                }}
                aria-current={isActive ? "true" : "false"}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                className={`nav-link focus-ring relative px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
                  isActive
                    ? "text-white"
                    : "text-white/70 hover:text-white hover:bg-white/5"
                }`}
                style={{
                  ...(isActive && {
                    textShadow: theme === "dark" ? "0 0 8px rgba(255,255,255,0.4)" : "none",
                  }),
                }}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        {/* Theme switcher & Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onThemeToggle}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Switch to Obsidian Neon (Dark)" : "Switch to Editorial Cream (Light)"}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-white/15 bg-white/5 text-white/85 hover:text-white hover:bg-white/15 transition-colors focus-ring"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              {theme === "light" ? "dark_mode" : "light_mode"}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings & Data"
            className="w-8 h-8 rounded-full flex items-center justify-center border border-white/15 bg-white/5 text-white/85 hover:text-white hover:bg-white/15 transition-colors focus-ring"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              settings
            </span>
          </button>
        </div>
      </nav>
    </header>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { FloatingHaze } from "./components/Background";
import FloatingQuickInput from "./components/FloatingQuickInput";
import NavigationDock from "./components/NavigationDock";
import SettingsModal from "./components/SettingsModal";
import TimetableModal from "./components/TimetableModal";
import Toast from "./components/Toast";
import { PlanoraProvider, usePlanora } from "./context/PlanoraContext";
import SectionHealth from "./views/SectionHealth";
import SectionHistory from "./views/SectionHistory";
import SectionPlanner from "./views/SectionPlanner";
import SectionStudy from "./views/SectionStudy";

const SECTION_IDS = ["planner", "study", "health", "history"] as const;

function PlanoraShell() {
  const { theme, toggleTheme, todayKey } = usePlanora();
  const [activeDate, setActiveDate] = useState<string>(todayKey);
  const [activeSection, setActiveSection] = useState<string>("planner");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const [visibleSections, setVisibleSections] = useState<Record<string, boolean>>({
    planner: true,
  });

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      setToast({ message, actionLabel, onAction });
    },
    []
  );

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Scrollspy & subtle entrance visibility observer
  useEffect(() => {
    const spyObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            setVisibleSections((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
          }
        });
      },
      { threshold: 0.08 }
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: 0 }
    );

    SECTION_IDS.forEach((id) => {
      const el = sectionRefs.current[id];
      if (el) {
        spyObserver.observe(el);
        activeObserver.observe(el);
      }
    });

    return () => {
      spyObserver.disconnect();
      activeObserver.disconnect();
    };
  }, []);

  const scrollToSection = useCallback((id: string) => {
    const el = sectionRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.focus({ preventScroll: true });
      setActiveSection(id);
    }
  }, []);

  return (
    <div className="relative min-h-[100dvh] text-[var(--text-primary)]">
      {/* Persistent blurred hovering balls background */}
      <FloatingHaze theme={theme} />

      {/* Minimal floating top navigation dock */}
      <NavigationDock
        activeSection={activeSection}
        onNavigate={scrollToSection}
        theme={theme}
        onThemeToggle={toggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Continuous vertically scrolling 4-window workspace */}
      <main className="relative z-10 pb-24">
        <section
          id="planner"
          tabIndex={-1}
          ref={(el) => {
            sectionRefs.current.planner = el;
          }}
          data-visible={visibleSections.planner ? "true" : "false"}
          className="planora-section section-reveal focus:outline-none"
        >
          <SectionPlanner
            activeDate={activeDate}
            setActiveDate={setActiveDate}
            onToast={showToast}
          />
        </section>

        <div className="max-w-[var(--max-width)] mx-auto px-4 sm:px-6 lg:px-8">
          <hr className="border-t border-[var(--divider-color)]/30" />
        </div>

        <section
          id="study"
          tabIndex={-1}
          ref={(el) => {
            sectionRefs.current.study = el;
          }}
          data-visible={visibleSections.study ? "true" : "false"}
          className="planora-section section-reveal focus:outline-none"
        >
          <SectionStudy onToast={showToast} />
        </section>

        <div className="max-w-[var(--max-width)] mx-auto px-4 sm:px-6 lg:px-8">
          <hr className="border-t border-[var(--divider-color)]/30" />
        </div>

        <section
          id="health"
          tabIndex={-1}
          ref={(el) => {
            sectionRefs.current.health = el;
          }}
          data-visible={visibleSections.health ? "true" : "false"}
          className="planora-section section-reveal focus:outline-none"
        >
          <SectionHealth onToast={(m) => showToast(m)} />
        </section>

        <div className="max-w-[var(--max-width)] mx-auto px-4 sm:px-6 lg:px-8">
          <hr className="border-t border-[var(--divider-color)]/30" />
        </div>

        <section
          id="history"
          tabIndex={-1}
          ref={(el) => {
            sectionRefs.current.history = el;
          }}
          data-visible={visibleSections.history ? "true" : "false"}
          className="planora-section section-reveal focus:outline-none"
        >
          <SectionHistory
            onOpenSettings={() => setSettingsOpen(true)}
            onToast={showToast}
          />
        </section>
      </main>

      {/* Compact quick-entry control when scrolled past Planner */}
      <FloatingQuickInput
        visible={activeSection !== "planner"}
        activeDate={activeDate}
        onToast={(m) => showToast(m)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenTimetable={() => setTimetableOpen(true)}
        onToast={(m) => showToast(m)}
      />

      <TimetableModal
        open={timetableOpen}
        activeDate={activeDate}
        onClose={() => setTimetableOpen(false)}
        onToast={(m) => showToast(m)}
      />

      <Toast
        message={toast?.message}
        actionLabel={toast?.actionLabel}
        onAction={toast?.onAction}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <PlanoraProvider>
      <PlanoraShell />
    </PlanoraProvider>
  );
}

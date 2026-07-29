# Graph Report - Daily-Planner  (2026-07-28)

## Corpus Check
- 32 files · ~10,837 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 189 nodes · 398 edges · 19 communities (11 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e8bb6db1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- App.jsx
- date.js
- package.json
- TaskModal.jsx
- tasks.js
- Dashboard.jsx
- devDependencies
- vercel.json
- main.jsx
- PWA Support
- PWA Icon 192x192
- PWA Icon 512x512
- Maskable PWA Icon
- graphify.md
- graphify.md
- LocalStorage Persistence
- PWA Support

## God Nodes (most connected - your core abstractions)
1. `localDateKey()` - 18 edges
2. `fromDateKey()` - 16 edges
3. `App()` - 14 edges
4. `formatDate()` - 13 edges
5. `createTask()` - 12 edges
6. `useTasks()` - 11 edges
7. `isSupabaseConfigured()` - 11 edges
8. `workWindowDurationMinutes()` - 11 edges
9. `TaskCard()` - 10 edges
10. `Planora Daily Planner` - 10 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `usePlannerSettings()`  [EXTRACTED]
  src/App.jsx → src/hooks/usePlannerSettings.js
- `App()` --calls--> `useTaskLibrary()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTaskLibrary.js
- `App()` --calls--> `useTaskMilestones()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTaskMilestones.js
- `App()` --calls--> `useTasks()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTasks.js
- `App()` --calls--> `useTheme()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTheme.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Task Management Flow** — src_hooks_usetasks, src_components_taskcard, src_components_taskmodal, src_utils_tasks [EXTRACTED 0.90]
- **PWA Assets** — public_icons_icon_192_png, public_icons_icon_512_png, public_icons_maskable_icon_512_png, pwa_support [EXTRACTED 1.00]

## Communities (19 total, 8 thin omitted)

### Community 0 - "App.jsx"
Cohesion: 0.12
Nodes (16): AnimatedAura(), colors, Header(), Sidebar(), Toast(), DEFAULT_SETTINGS, readSettings(), usePlannerSettings() (+8 more)

### Community 1 - "date.js"
Cohesion: 0.17
Nodes (27): App(), combineDateAndTime(), fromDateKey(), getCalendarDays(), getCurrentPlannerDateKey(), getPlannerDayRange(), isDateInCurrentWeek(), isSameMonth() (+19 more)

### Community 2 - "package.json"
Cohesion: 0.10
Nodes (20): gsap, dependencies, gsap, react, react-dom, @supabase/supabase-js, engines, node (+12 more)

### Community 3 - "TaskModal.jsx"
Cohesion: 0.21
Nodes (23): DailyTimePanel(), TaskCard(), emptyForm(), emptyWindow(), formFromTask(), TaskModal(), windowStartDate(), availableWorkWindows() (+15 more)

### Community 4 - "tasks.js"
Cohesion: 0.34
Nodes (15): loadTasks(), parseTasks(), persistTasks(), useTasks(), getSupabase(), isSupabaseConfigured(), ensureAuth(), fetchRemoteSnapshot() (+7 more)

### Community 5 - "Dashboard.jsx"
Cohesion: 0.25
Nodes (9): EmptyState(), IncompleteTracker(), ProgressRing(), milestoneColors, nextFourteenDates(), WeeklyScheduler(), DATE_FORMATTER, formatDate() (+1 more)

### Community 6 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, tailwindcss, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite (+3 more)

### Community 7 - "vercel.json"
Cohesion: 0.25
Nodes (7): buildCommand, framework, headers, installCommand, outputDirectory, rewrites, $schema

### Community 9 - "PWA Support"
Cohesion: 0.13
Nodes (14): Bookmark and Install, Deploy to Vercel, Features, Import into Vercel, Install and Run, Install in Chrome as a Desktop App, LocalStorage, Planora Daily Planner (+6 more)

## Knowledge Gaps
- **50 isolated node(s):** `name`, `private`, `version`, `type`, `node` (+45 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `localDateKey()` connect `date.js` to `App.jsx`, `TaskModal.jsx`, `Dashboard.jsx`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Why does `useTasks()` connect `tasks.js` to `App.jsx`, `date.js`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Why does `fromDateKey()` connect `date.js` to `App.jsx`, `TaskModal.jsx`, `Dashboard.jsx`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _50 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
- **Should `PWA Support` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
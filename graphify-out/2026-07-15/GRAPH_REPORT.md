# Graph Report - .  (2026-07-15)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 156 nodes · 340 edges · 14 communities (9 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.54)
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

## God Nodes (most connected - your core abstractions)
1. `localDateKey()` - 18 edges
2. `fromDateKey()` - 16 edges
3. `App()` - 14 edges
4. `formatDate()` - 13 edges
5. `createTask()` - 12 edges
6. `workWindowDurationMinutes()` - 11 edges
7. `TaskCard()` - 10 edges
8. `TaskModal()` - 9 edges
9. `totalWorkWindowMinutes()` - 9 edges
10. `workWindowWorkedMinutes()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `getMonthlyProgress()` --calls--> `isSameMonth()`  [EXTRACTED]
  src/utils/tasks.js → src/utils/date.js
- `App()` --calls--> `usePlannerSettings()`  [EXTRACTED]
  src/App.jsx → src/hooks/usePlannerSettings.js
- `App()` --calls--> `useTaskLibrary()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTaskLibrary.js
- `App()` --calls--> `useTaskMilestones()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTaskMilestones.js
- `App()` --calls--> `useTasks()`  [EXTRACTED]
  src/App.jsx → src/hooks/useTasks.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Task Management Flow** — src_hooks_usetasks, src_components_taskcard, src_components_taskmodal, src_utils_tasks [EXTRACTED 0.90]
- **PWA Assets** — public_icons_icon_192_png, public_icons_icon_512_png, public_icons_maskable_icon_512_png, pwa_support [EXTRACTED 1.00]

## Communities (14 total, 5 thin omitted)

### Community 0 - "App.jsx"
Cohesion: 0.11
Nodes (17): LocalStorage Persistence, AnimatedAura(), colors, Header(), Sidebar(), Toast(), DEFAULT_SETTINGS, readSettings() (+9 more)

### Community 1 - "date.js"
Cohesion: 0.17
Nodes (23): App(), windowStartDate(), availableWorkWindows(), combineDateAndTime(), formatMonth(), fromDateKey(), getCalendarDays(), getCurrentPlannerDateKey() (+15 more)

### Community 2 - "package.json"
Cohesion: 0.11
Nodes (18): gsap, dependencies, gsap, react, react-dom, engines, node, name (+10 more)

### Community 3 - "TaskModal.jsx"
Cohesion: 0.31
Nodes (16): DailyTimePanel(), TaskCard(), emptyForm(), emptyWindow(), formFromTask(), TaskModal(), formatDuration(), formatTime() (+8 more)

### Community 4 - "tasks.js"
Cohesion: 0.24
Nodes (15): loadTasks(), parseTasks(), persistTasks(), useTasks(), createTask(), getMonthlyProgress(), markExpiredWindows(), normalizeWorkWindows() (+7 more)

### Community 5 - "Dashboard.jsx"
Cohesion: 0.21
Nodes (9): EmptyState(), IncompleteTracker(), ProgressRing(), milestoneColors, nextFourteenDates(), WeeklyScheduler(), DATE_FORMATTER, formatDate() (+1 more)

### Community 6 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, tailwindcss, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite (+3 more)

### Community 7 - "vercel.json"
Cohesion: 0.25
Nodes (7): buildCommand, framework, headers, installCommand, outputDirectory, rewrites, $schema

## Knowledge Gaps
- **35 isolated node(s):** `name`, `private`, `version`, `type`, `node` (+30 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `localDateKey()` connect `date.js` to `App.jsx`, `TaskModal.jsx`, `tasks.js`, `Dashboard.jsx`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Why does `fromDateKey()` connect `date.js` to `App.jsx`, `TaskModal.jsx`, `tasks.js`, `Dashboard.jsx`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Why does `devDependencies` connect `devDependencies` to `package.json`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _35 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11396011396011396 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
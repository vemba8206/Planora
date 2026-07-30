# Graph Report - .  (2026-07-30)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 128 nodes · 153 edges · 31 communities (16 shown, 15 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.81)
- Token cost: 560 input · 298 output

## Graph Freshness
- Built from commit: `5ff6ed5c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Local Storage Management
- Data Context and Sync
- Project Metadata
- Development Tooling
- Core Runtime Dependencies
- Deployment Configuration
- Graphify Integration
- iOS App Icon
- Brand Assets
- PWA Standard Icon
- PWA Large Icon
- PWA Adaptive Icon
- Visual Effects
- Daily Schedule View
- Task Progress Tracking
- Task Item UI
- Task Editor Modal
- Weekly Planning View
- Task Sync Logic
- Date Management
- Task Entities
- Main Dashboard

## God Nodes (most connected - your core abstractions)
1. `PlannerProvider()` - 14 edges
2. `resetPlannerData()` - 6 edges
3. `scripts` - 5 edges
4. `loadPlannerData()` - 5 edges
5. `persistLocally()` - 5 edges
6. `subscribePlannerData()` - 5 edges
7. `loadLocalData()` - 4 edges
8. `saveLocalData()` - 4 edges
9. `fetchRemoteData()` - 4 edges
10. `scheduleSave()` - 4 edges

## Surprising Connections (you probably didn't know these)
- `Changelog` --references--> `Supabase Schema`  [EXTRACTED]
  CHANGELOG.md → supabase/schema.sql
- `README` --references--> `Supabase Setup Guide`  [EXTRACTED]
  README.md → SUPABASE_SETUP.md
- `Graphify Workflow` --conceptually_related_to--> `Graphify Rule`  [INFERRED]
  .agents/workflows/graphify.md → .agents/rules/graphify.md
- `PlannerProvider()` --calls--> `loadPlannerData()`  [EXTRACTED]
  src/context/PlannerContext.jsx → src/services/plannerSync.js
- `PlannerProvider()` --calls--> `persistLocally()`  [EXTRACTED]
  src/context/PlannerContext.jsx → src/services/plannerSync.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Local-First Data Flow** — src_context_plannercontext, src_services_plannersync, localstorage, supabase_cloud [EXTRACTED 1.00]
- **Planner State Hooks** — src_hooks_usetasks, src_hooks_usetaskmilestones, src_hooks_usetasklibrary, src_hooks_useplannersettings, src_hooks_usetheme [EXTRACTED 0.90]
- **Graphify Knowledge Management System** — agents_rules_graphify_graphify, agents_workflows_graphify_graphify, agents_rules_graphify_cli, agents_rules_graphify_mcp, agents_workflows_graphify_skill [EXTRACTED 1.00]
- **Task Management Flow** — src_hooks_usetasks, src_components_taskcard, src_components_taskmodal, src_utils_tasks [EXTRACTED 0.90]
- **PWA Assets** — public_icons_icon_192_png, public_icons_icon_512_png, public_icons_maskable_icon_512_png, pwa_support [EXTRACTED 1.00]

## Communities (31 total, 15 thin omitted)

### Community 0 - "Local Storage Management"
Cohesion: 0.11
Nodes (26): Changelog, LocalStorage, README, Supabase Client, clearLocalData(), KEYS, loadLocalData(), read() (+18 more)

### Community 1 - "Data Context and Sync"
Cohesion: 0.16
Nodes (20): Local-First Architecture, App(), isNewer(), normalizeLibraryTask(), normalizeMilestone(), normalizeSettings(), normalizeTasks(), PlannerContext (+12 more)

### Community 2 - "Project Metadata"
Cohesion: 0.17
Nodes (11): engines, node, name, private, scripts, build, dev, preview (+3 more)

### Community 3 - "Development Tooling"
Cohesion: 0.18
Nodes (11): devDependencies, tailwindcss, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite (+3 more)

### Community 4 - "Core Runtime Dependencies"
Cohesion: 0.22
Nodes (9): gsap, dependencies, gsap, react, react-dom, @supabase/supabase-js, react, react-dom (+1 more)

### Community 5 - "Deployment Configuration"
Cohesion: 0.25
Nodes (7): buildCommand, framework, headers, installCommand, outputDirectory, rewrites, $schema

### Community 6 - "Graphify Integration"
Cohesion: 0.40
Nodes (5): Graphify CLI, Graphify Rule, Graphify MCP, Graphify Workflow, Graphify Skill

## Knowledge Gaps
- **52 isolated node(s):** `$schema`, `framework`, `buildCommand`, `outputDirectory`, `installCommand` (+47 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `Development Tooling` to `Project Metadata`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Core Runtime Dependencies` to `Project Metadata`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `PlannerProvider()` (e.g. with `normalizeLibraryTask()` and `normalizeMilestone()`) actually correct?**
  _`PlannerProvider()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `framework`, `buildCommand` to the rest of the system?**
  _52 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Local Storage Management` be split into smaller, more focused modules?**
  _Cohesion score 0.11375661375661375 - nodes in this community are weakly interconnected._
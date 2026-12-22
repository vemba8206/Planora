# Changelog

All notable changes to Planora are recorded in this file.

---

## [1.1.0] — 2026-07-30

### Architecture

**Restored Local-First Architecture**

The application has been refactored to enforce the correct local-first data flow:

```
User Action → React State → LocalStorage → Supabase (background)
```

Previously, Supabase was the primary data source and LocalStorage was absent from the load path. The application would start with empty state if Supabase was unavailable, slow, or unconfigured.

---

### Files Modified

#### `src/services/plannerSync.js`

**Why modified:** This file was the root cause of multiple bugs.

**Bugs fixed:**

- **No LocalStorage persistence** — The previous version had no `localStorage.getItem` or `localStorage.setItem` calls. The README described a LocalStorage layer (`planora.tasks.v1`, `planora.taskMilestones.v1`) that did not exist in code. Every refresh or Supabase failure wiped all data.
- **`scheduleSave` Promise leak** — The debounce implementation created a new Promise per call but only resolved the *last* Promise. All earlier callers hung indefinitely with unresolved Promises, leaking memory and preventing `savedAt` from updating correctly.
- **Race condition in debounce** — If `saveInFlight` was set, the code chained a `.then()` onto it but only resolved the inner Promise, not the outer one. The outer Promise never resolved.
- **`fetchPlannerData` threw on no-Supabase** — The function threw `new Error("Supabase is not configured")` when env vars were missing. The caller in `PlannerContext.jsx` only had a `.catch()` that set `loadError`, leaving the app with no data.
- **No retry / reconnect safety** — The `initOnlineSync` handler called `flushSave` without error handling. An unhandled rejection would surface as an uncaught Promise error.

**Changes made:**

- Added `loadPlannerData()` — reads `planora.planner.v2` from LocalStorage synchronously. Falls back to backup key if primary is missing. Returns `EMPTY_PLANNER` if nothing is stored.
- Added `persistLocally(data)` — writes full snapshot to LocalStorage immediately, creating a backup of the previous value before overwriting.
- Added `fetchRemoteData()` — replaces `fetchPlannerData()`. Never throws. Returns `null` on any failure. Callers decide whether to apply or ignore remote data based on timestamps.
- Rewrote `scheduleSave()` — uses a shared `savePromiseResolvers` array. All callers that accumulate during a debounce window are resolved together when the save completes. No Promises ever leak.
- Rewrote `flushSave()` — resolves any pending `scheduleSave` callers before performing the immediate push, preventing stale Promises.
- Wrapped `pushToSupabase()` and `subscribePlannerData()` in `try/catch` so Supabase errors never propagate to React.
- Fixed `initOnlineSync` to call `.catch()` on the flush Promise.

**New LocalStorage keys:**

| Key | Purpose |
|---|---|
| `planora.planner.v2` | Primary planner snapshot |
| `planora.planner.v2.backup` | Safety backup (written before each overwrite) |

---

#### `src/context/PlannerContext.jsx`

**Why modified:** `PlannerContext` depended on `fetchPlannerData` (which threw on no-Supabase) as the *only* data source. LocalStorage was never read.

**Bugs fixed:**

- **No LocalStorage read on startup** — The `useEffect` on mount only called `fetchPlannerData()`. If Supabase failed, the app started empty. Now `loadPlannerData()` is called synchronously, and `setIsReady(true)` is called immediately after — the UI is usable before Supabase responds.
- **Reset flow race condition** — `resetPlanner` called `setTasks([])` before `resetPlannerData()`. This triggered the cloud-sync `useEffect` with empty state while the flush was still in flight, potentially saving the empty state at the wrong time. Now `resetPlannerData()` clears LocalStorage first, sets `isRemoteUpdateRef.current = true` to suppress the echo-push, then clears React state.
- **Echo suppression gap** — The realtime subscription applied any incoming remote data unconditionally (after the echo time window). Now it also compares `remote.updatedAt` to the local timestamp and ignores stale remote data.
- **`applyRemoteData` was not `useCallback`-wrapped** — This caused the realtime subscription `useEffect` to unnecessarily re-run on every render because the function reference changed.
- **`persistLocally` missing** — LocalStorage was never written after state changes. Now the `useEffect` that depends on `[tasks, milestones, libraryTasks, settings, theme, isReady]` calls `persistLocally(dataRef.current)` synchronously before scheduling the Supabase push.
- **`library` field mapping** — `libraryTasks` (React state name) vs `library` (storage/Supabase column name) was inconsistently handled. Now `persistLocally` normalizes the key, and `scheduleSave` receives `{ ...snapshot, library: snapshot.libraryTasks }`.

---

#### `supabase/schema.sql`

**Why modified:** The previous schema used bare `CREATE POLICY` statements that would error if run a second time (e.g., after a failed deployment). Updated to use `DO $$ ... IF NOT EXISTS` blocks so the schema is safe to re-run.

---

#### `README.md`

**Why modified:** The README contained incorrect information:

- Referenced `src/services/taskSync.js` (file does not exist — correct name is `plannerSync.js`).
- Referenced `user_tasks` table (old name — correct name is `planner_data`).
- Referenced LocalStorage keys `planora.tasks.v1`, `planora.taskMilestones.v1` that did not exist in code.
- Described anonymous Supabase auth (not used — the app uses anon key directly).
- Missing reference to `SUPABASE_SETUP.md` and `CHANGELOG.md`.

---

#### `SUPABASE_SETUP.md` (new file)

**Why created:** The setup instructions were embedded in `README.md` but referenced incorrect file names and described a different authentication architecture. A separate, accurate setup document was created.

**Contents:**
- Supabase project creation
- Schema application
- Realtime configuration
- Environment variables
- Cross-device sync (workspace ID)
- Data flow explanation (technical)
- Deployment to Vercel
- Testing checklist
- Troubleshooting table

---

### Bugs Fixed Summary

| Bug | Severity | Fix |
|---|---|---|
| No LocalStorage read on startup | Critical | `loadPlannerData()` added to `plannerSync.js`; called synchronously in `PlannerContext` mount |
| No LocalStorage write on state change | Critical | `persistLocally()` called in state-change `useEffect` |
| App empty after refresh without Supabase | Critical | LocalStorage load happens before Supabase, regardless of network |
| `scheduleSave` Promise leak | High | Shared `savePromiseResolvers` array resolves all callers together |
| Reset race condition | High | `resetPlannerData()` runs before state is cleared; echo-push suppressed |
| `fetchPlannerData` throws on no-Supabase | High | Replaced with `fetchRemoteData()` that returns `null` on failure |
| Stale realtime updates applied | Medium | Timestamp comparison before applying remote data |
| `initOnlineSync` unhandled rejection | Medium | Added `.catch()` to flush Promise |
| README references wrong file names | Low | README fully rewritten |
| Schema not idempotent | Low | Policy creation wrapped in `IF NOT EXISTS` |

---

### Offline Behavior After Fix

| Scenario | Before | After |
|---|---|---|
| Refresh with Supabase offline | Empty state | Full data from LocalStorage |
| Refresh with no Supabase configured | Empty state | Full data from LocalStorage |
| Network drops mid-session | State preserved in memory only | State persisted to LocalStorage; flushed on reconnect |
| Reset planner | Race condition possible | Atomic: LocalStorage cleared first, then state, then Supabase |
| Browser crash / forced close | Data lost if Supabase save hadn't fired | Data in LocalStorage since last state change |

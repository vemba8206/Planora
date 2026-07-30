# Planora Daily Planner

A **local-first** daily planner built with React 19, Vite, Tailwind CSS v4, GSAP, canvas animations, and PWA support.
Planora runs completely offline. Supabase is an optional cloud-sync layer.

→ **[Supabase Setup Guide](./SUPABASE_SETUP.md)** — create a project, apply the schema, and enable cross-device sync.

---

## Architecture

```
User Action
    ↓
React State
    ↓
LocalStorage  ← primary source of truth (always, instant, offline-safe)
    ↓
Supabase      ← background sync (optional, non-blocking, debounced 800 ms)
```

- **LocalStorage is always written first.** Nothing is ever lost on refresh, network loss, or auth failure.
- **Supabase enhances** the experience with cross-device sync. If it fails, the app continues without interruption.
- **No login screen.** Authentication is invisible.

---

## Features

- Create, edit, delete, reorder, complete, and track progress for tasks.
- Store title, description, date, total planned duration, work windows, priority, status, and progress.
- Track every work window with its scheduled duration, actual minutes worked, completion checkbox, and individual progress bar.
- Automatically calculate weighted task progress from actual time worked across all windows.
- Set a custom planner-day boundary per date (e.g., ending at 3:00 AM for late-night sessions).
- Close a planner day manually with `Day completed`; unfinished tasks move to incomplete tracking.
- Dashboard scheduler for the next 10 days of dated task targets, plus productivity stats, incomplete tasks, and streaks.
- Task-specific timeline milestones inside the dashboard.
- Search, filters, compact sidebar, light/dark mode toggle.
- GSAP reveal animations and a canvas aura background.
- Installable Progressive Web App (offline shell caching, standalone mode, app icons).
- Full offline support — the app works with no internet connection.
- Optional Supabase cross-device sync with echo suppression and timestamp-based merge.

---

## Project Structure

```text
daily-planner/
  index.html
  package.json
  vercel.json
  vite.config.js
  SUPABASE_SETUP.md          ← Supabase setup guide
  CHANGELOG.md               ← change history
  supabase/
    schema.sql               ← run once in Supabase SQL Editor
  public/
    apple-touch-icon.png
    favicon.svg
    icons/
      icon-192.png
      icon-512.png
      maskable-icon-512.png
  src/
    App.jsx                  ← root component + layout
    main.jsx                 ← React entry point
    index.css                ← global styles
    pwa.js                   ← PWA registration
    context/
      PlannerContext.jsx     ← central state + LocalStorage + Supabase sync
    components/
      AnimatedAura.jsx
      DailyTimePanel.jsx
      EmptyState.jsx
      Header.jsx
      IncompleteTracker.jsx
      ProgressRing.jsx
      Sidebar.jsx
      StatCard.jsx
      TaskCard.jsx
      TaskModal.jsx
      Toast.jsx
      WeeklyScheduler.jsx
    hooks/
      usePlannerSettings.js  ← settings slice from context
      useTaskLibrary.js      ← library slice from context
      useTaskMilestones.js   ← milestones slice from context
      useTasks.js            ← tasks slice from context
      useTheme.js            ← theme slice from context
    lib/
      supabase.js            ← lazy Supabase client (no-ops when unconfigured)
    services/
      localStore.js            ← granular LocalStorage read/write per field
      plannerSync.js           ← orchestrates LocalStorage load + Supabase background sync
    utils/
      date.js                ← date helpers
      tasks.js               ← task creation, validation, stats
    views/
      Dashboard.jsx          ← main planner view
```

---

## Install and Run

Requires **Node.js 20.19** or newer.

```bash
cd daily-planner
npm install
npm run dev
```

Open the local address printed by Vite (normally `http://localhost:5173`).

Without Supabase env vars the app runs in **LocalStorage-only mode** — fully functional with no cloud dependency.

---

## LocalStorage Keys

| Key | Contents |
|---|---|
| `planora.planner.v2` | Full planner snapshot (tasks, milestones, library, settings, theme) |
| `planora.planner.v2.backup` | Previous snapshot (safety backup before each write) |

Data is written immediately on every state change and read synchronously on startup.
A backup copy is kept so corrupted data can be recovered automatically.

---

## Supabase Cloud Sync (optional)

See **[SUPA  
BASE_SETUP.md](./SUPABASE_SETUP.md)** for the complete guide.

**Quick summary:**

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Run `supabase/schema.sql` in the SQL Editor.
3. Copy Project URL + anon public key into `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   VITE_PLANNER_WORKSPACE_ID=default
   ```
4. Restart `npm run dev`.

If any env var is missing, the app silently stays in LocalStorage-only mode.

---

## How Data Flows

### On startup

```
loadPlannerData()        → reads planora.planner.v2 from LocalStorage  (instant)
→ setIsReady(true)       → UI renders immediately
→ fetchRemoteData()      → optional background Supabase fetch
  → if remote is newer   → applyRemoteData() merges into state
```

### On every user action

```
editTask(...)
→ setTasks(...)          → React re-render
→ persistLocally(...)    → writes to planora.planner.v2 (synchronous)
→ scheduleSave(...)      → debounced Supabase upsert (800 ms, background)
```

### On reconnect (offline → online)

```
window online event
→ flushSave(currentData) → immediate Supabase push of latest LocalStorage snapshot
```

---

## Deploy to Vercel

`vercel.json` is pre-configured with the SPA rewrite, build commands, and PWA-friendly headers.

### Push to GitHub

```bash
git init
git add .
git commit -m "Deploy Planora"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

### Import into Vercel

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **Add New → Project** and select your repository.
3. Choose the **Vite** framework preset.
4. Add environment variables (if using Supabase):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_PLANNER_WORKSPACE_ID` (optional, defaults to `default`)
5. Click **Deploy**.

### Redeploy

```bash
git add .
git commit -m "Update planner"
git push
```

Vercel detects the push and deploys automatically.

---

## Production Build

```bash
npm run build
npm run preview
```

The optimized PWA is output to `dist/` including `manifest.json`, service worker, and icons.

---

## Install as Desktop App (Chrome)

1. Open the app URL (preview or deployed).
2. Click the install icon in the address bar, or open the three-dot menu → **Install Planora**.
3. Confirm. Planora opens in standalone mode.

The service worker caches the app shell so the interface loads offline. Task data is always in LocalStorage.

---

## PWA Configuration

Configured in `vite.config.js` using `vite-plugin-pwa`. During `npm run build`, the plugin:

- Generates `dist/manifest.json`.
- Registers a service worker (Workbox).
- Precaches HTML, CSS, JS, JSON, SVG, and PNG assets.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Tasks missing after refresh | Old LocalStorage key format | Clear `planora.*` keys in DevTools → Application → Storage |
| No cloud sync | Missing `.env` variables | Add both vars, restart `npm run dev` |
| No Supabase requests in Network tab | Env vars not loaded | File must be `.env` at project root; restart dev server |
| Schema error in SQL Editor | Running partial schema | Copy the entire `supabase/schema.sql` and re-run |
| `relation "planner_data" does not exist` | Step 2 skipped | Run `supabase/schema.sql` |
| Tasks don't match on a second device | Different `VITE_PLANNER_WORKSPACE_ID` | Set the same value in `.env` on both devices |
| Deployed site doesn't sync | Vercel env vars missing | Add vars in Vercel Settings → Environment Variables, then redeploy |

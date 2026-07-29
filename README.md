# Planora Daily Planner

A modern local-first daily planner built with React, Vite, Tailwind CSS, GSAP, canvas motion, and PWA support. Planora includes task scheduling, drag-and-drop ordering, task milestone timelines, light/dark modes, filtering, offline caching, desktop installation, and instant persistence.

## Features

- Create, edit, delete, reorder, complete, and track progress for tasks.
- Store title, description, date, total planned duration, work windows, priority, status, and progress.
- Track every work window with its scheduled duration, actual minutes worked, completion checkbox, and individual progress bar.
- Automatically calculate weighted task progress from actual time worked across all windows, and grow the task's total time when its windows exceed the current total.
- Set a custom planner-day boundary per date, including late-night endings such as 3:00 AM.
- Close a planner day manually with `Day completed`; unfinished tasks move to incomplete tracking with their progress percentage.
- Dashboard scheduler for the next 10 days of dated task targets, plus productivity, incomplete tasks, streaks, and today's total planned time.
- Task-specific timeline milestones directly inside the dashboard.
- Selected-day time totals, task search, filters, compact sidebar, and small theme toggle.
- Violet, fuchsia, imperial-red, and dark-grey UI refresh with GSAP reveal animations and a canvas aura background.
- Incomplete tracking for tasks that pass their planner-day end without being completed, or unfinished tasks from a day you manually close.
- Installable Progressive Web App with `manifest.json`, app icons, standalone mode, and offline app-shell caching.
- Automatic LocalStorage saving, previous-state backup, and delete undo.
- Optional Supabase cloud sync: tasks push to the cloud when env vars are set, with offline-first LocalStorage and last-write-wins merge on startup.

## Project Structure

```text
daily-planner/
  index.html
  package.json
  vercel.json
  public/
    apple-touch-icon.png
    favicon.svg
    icons/
      icon-192.png
      icon-512.png
      maskable-icon-512.png
  vite.config.js
  src/
    App.jsx
    index.css
    main.jsx
    components/
      AnimatedAura.jsx
      EmptyState.jsx
      Header.jsx
      DailyTimePanel.jsx
      IncompleteTracker.jsx
      ProgressRing.jsx
      Sidebar.jsx
      StatCard.jsx
      TaskCard.jsx
      TaskModal.jsx
      Toast.jsx
      WeeklyScheduler.jsx
    hooks/
      usePlannerSettings.js
      useTaskMilestones.js
      useTasks.js
      useTheme.js
    lib/
      supabase.js
    services/
      taskSync.js
    utils/
      date.js
      tasks.js
    views/
      Dashboard.jsx
  supabase/
    schema.sql
```

## Install and Run

Install Node.js 20.19 or newer, then run:

```bash
cd daily-planner
npm install
npm run dev
```

Open the local address printed by Vite, normally `http://localhost:5173`.

Without Supabase env vars, the app runs in **LocalStorage-only mode** — same as before cloud sync was added.

## Supabase Setup (optional cloud sync)

Planora is **local-first**: LocalStorage is always the immediate source of truth. Supabase is optional backup/sync — if you skip it, the app works exactly as before with no code changes.

When connected, the app:

1. Signs in anonymously on first sync (no login UI).
2. Stores your full task list as one JSON row in Supabase.
3. Pushes changes ~500 ms after each edit (debounced).
4. Merges local and remote data on startup (newer timestamp wins).

```text
Browser (Planora)
  │
  ├─ LocalStorage  ← immediate reads/writes (always)
  │
  └─ Supabase      ← optional cloud backup (when .env is set)
       └─ user_tasks table (one row per browser user)
```

### Quick checklist

| Step | Action |
|---|---|
| 1 | Create a Supabase project |
| 2 | Run `supabase/schema.sql` in the SQL Editor |
| 3 | Enable **Anonymous sign-ins** in Auth |
| 4 | Copy Project URL + anon key into `.env` |
| 5 | Restart `npm run dev` and verify in Table Editor |

---

### Step 1 — Create a Supabase project

1. Sign up or log in at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Click **New project**.
3. Pick an organization, name (e.g. `planora`), database password, and region.
4. Click **Create new project** and wait ~1–2 minutes for provisioning.

You do not need the Supabase CLI for this app — everything is done in the dashboard.

---

### Step 2 — Create the database table

1. In your project, open **SQL Editor** (left sidebar).
2. Click **New query**.
3. Open `supabase/schema.sql` from this repo, copy the entire file, and paste it into the editor.
4. Click **Run** (or press Ctrl+Enter).

This creates:

- **`public.user_tasks`** — one row per user; the `tasks` column holds your full task array as JSONB.
- **Row Level Security (RLS)** — users can only read/write their own row.
- An index on `user_id` for fast lookups.

To confirm: go to **Table Editor** → you should see `user_tasks` (empty until the app syncs).

---

### Step 3 — Enable anonymous sign-in

The app uses Supabase **anonymous auth** so there is no login screen. Each browser gets a unique anonymous user ID.

1. Go to **Authentication** → **Providers** (or **Sign In / Providers**).
2. Find **Anonymous sign-ins**.
3. Toggle it **ON** and save.

Without this step, sync fails with `[taskSync] Anonymous auth failed` in the browser console.

**Important:** Anonymous users are **per browser/device**. Opening Planora in Chrome and Firefox creates two separate cloud rows. To share tasks across devices you would need email/OAuth login (not implemented yet).

---

### Step 4 — Get your API credentials

1. Go to **Project Settings** (gear icon) → **API**.
2. Copy these two values:

| Supabase dashboard field | Put in `.env` as |
|---|---|
| **Project URL** | `VITE_SUPABASE_URL` |
| **anon public** key (under *Project API keys*) | `VITE_SUPABASE_ANON_KEY` |

Use the **`anon` / `public` key only** — never put the `service_role` key in the frontend. The anon key is safe to expose in a Vite app; RLS protects your data.

---

### Step 5 — Connect the app (`.env` file)

In the project root (`daily-planner/`), create a `.env` file:

**Windows (PowerShell or CMD):**

```bash
copy .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Edit `.env` with your real values:

```env
VITE_SUPABASE_URL=https://abcdefghijklmnop.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Rules:

- File must be named `.env` and sit next to `package.json`.
- Variable names must start with `VITE_` so Vite exposes them to the browser.
- **Restart the dev server** after any `.env` change — Vite only reads env vars at startup.

```bash
npm run dev
```

If either variable is missing or empty, the app silently stays in LocalStorage-only mode (no errors).

---

### Step 6 — Verify it works

1. Open `http://localhost:5173`.
2. Open DevTools → **Console** — there should be no `[taskSync]` errors.
3. DevTools → **Network** — filter by your Supabase hostname; after load you should see auth and `user_tasks` requests.
4. Create or edit a task, wait ~1 second.
5. In Supabase → **Table Editor** → `user_tasks` → one row with your tasks JSON in the `tasks` column.

**Success looks like:** one row, `user_id` = a UUID, `tasks` = your task array, `updated_at` = recent timestamp.

---

### How the connection works in code

| File | Role |
|---|---|
| `src/lib/supabase.js` | Reads `VITE_SUPABASE_*` env vars; creates the Supabase client when both are set |
| `src/services/taskSync.js` | Anonymous auth, fetch/push to `user_tasks`, debounced sync, offline queue, merge logic |
| `src/hooks/useTasks.js` | Loads LocalStorage first, merges with cloud on startup, triggers sync on every task change |
| `supabase/schema.sql` | Database table + RLS policies (run once in Supabase) |

Flow on each task change:

```text
edit task → save to LocalStorage → scheduleCloudSync (500 ms debounce)
                                          → signInAnonymously (if needed)
                                          → upsert user_tasks row
```

Flow on app load:

```text
read LocalStorage → hydrateFromCloud → fetch remote row
                                    → merge by timestamp (last-write-wins)
                                    → push local if local is newer or pending offline edits
```

### Sync behavior summary

- **On startup:** LocalStorage loads instantly; cloud merge runs in the background when online.
- **On every change:** LocalStorage writes immediately; cloud push is debounced (~500 ms).
- **Offline:** edits stay in LocalStorage; a pending flag flushes to Supabase when you come back online.
- **Without `.env`:** cloud sync is skipped entirely — no Supabase code path runs.

## Deploy to Vercel

Vercel settings for this app are already configured in `vercel.json`:

- Framework preset: `Vite`
- Install command: `npm install`
- Build command: `npm run build`
- Output directory: `dist`

The `vercel.json` file also includes the SPA rewrite needed for React routes and PWA-friendly headers for `sw.js` and `manifest.json`.

### Push to GitHub

Create a new GitHub repository, then run these commands from this folder:

```bash
git init
git add .
git commit -m "Deploy Planora daily planner"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY_NAME.git
git push -u origin main
```

Replace `YOUR_USERNAME` and `YOUR_REPOSITORY_NAME` with your real GitHub account and repository name.

### Import into Vercel

1. Go to `https://vercel.com`.
2. Sign in with GitHub.
3. Click `Add New` then `Project`.
4. Select the GitHub repository for this planner.
5. Choose the `Vite` framework preset.
6. Confirm these settings:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
7. Click `Deploy`.

If using Supabase, add the same two environment variables **before** redeploying (Vite bakes `VITE_*` vars in at build time):

1. Vercel project → **Settings** → **Environment Variables**
2. Add `VITE_SUPABASE_URL` = your Project URL
3. Add `VITE_SUPABASE_ANON_KEY` = your anon public key
4. Enable for **Production** (and **Preview** if you want sync on preview deploys)
5. **Redeploy** — existing deploys do not pick up new env vars until rebuilt

After deployment, Vercel gives you a permanent HTTPS URL. Use that URL normally; you do not need `npm run dev` or `npm run preview` after the app is deployed.

### Redeploy Later

After making future changes:

```bash
git add .
git commit -m "Update planner"
git push
```

Vercel automatically detects the push and deploys a new version.

### Bookmark and Install

To bookmark the deployed app, open the Vercel HTTPS URL in Chrome and press `Ctrl+D`.

To install it as a desktop app in Chrome:

1. Open the deployed HTTPS URL.
2. Wait for the app to load once.
3. Click the install icon in the address bar, or open Chrome's three-dot menu.
4. Choose `Cast, save, and share` then `Install Planora`.
5. Confirm the install.

After it is installed, Planora opens in standalone desktop-app mode. Task data saves in LocalStorage immediately and syncs to Supabase when env vars are configured.

## Production PWA Build

```bash
npm run build
```

The optimized production PWA is generated in `dist/`. The build includes the app files, `manifest.json`, generated service worker files, and installable icons.

## Run the Production Version

After `npm run build`, serve the `dist` folder with any static web server. The easiest beginner-friendly option in this project is:

```bash
npm run preview
```

Open the printed local URL, normally `http://localhost:4173`.

You do not need `npm run dev` for production. Chrome requires a real web address such as `localhost` or HTTPS for service workers and app installation, so opening `dist/index.html` directly from the file system is not enough for the install button.

## Install in Chrome as a Desktop App

1. Run `npm run build`.
2. Run `npm run preview`.
3. Open the preview URL in Chrome.
4. Click the install icon in the address bar, or open Chrome's three-dot menu and choose `Cast, save, and share` then `Install Planora`.
5. Confirm the install.

After installation, Planora opens like a desktop app in standalone mode. Visit the production version once while online so the service worker can cache the app shell; after that, the interface can reopen offline and your tasks still come from LocalStorage.

## PWA Setup

PWA support is configured in `vite.config.js` with `vite-plugin-pwa`. The plugin generates `dist/manifest.json` during `npm run build`, registers a service worker automatically, and precaches the built HTML, CSS, JavaScript, JSON, SVG, and PNG assets where possible.

## Troubleshooting (Supabase)

| Symptom | Likely cause | Fix |
|---|---|---|
| App runs but no cloud sync | Missing or wrong `.env` | Add both vars, restart `npm run dev` |
| No Supabase requests in Network tab | Env vars not loaded | File must be `.env` at project root; restart dev server |
| `[taskSync] Anonymous auth failed` | Anonymous sign-in disabled | Authentication → Providers → Anonymous → Enable |
| `[taskSync] Fetch/Push failed` | Schema not applied or RLS issue | Re-run full `supabase/schema.sql` in SQL Editor |
| `relation "user_tasks" does not exist` | Step 2 skipped | Run `supabase/schema.sql` |
| Row never appears in Table Editor | Auth or RLS failure | Check console; confirm anonymous auth + schema |
| Tasks don't match on second device | Anonymous auth = per-browser user | Expected — each browser has its own `user_id` |
| Deployed site doesn't sync | Vercel env vars missing | Add vars in Vercel settings, then redeploy |

## LocalStorage

Tasks are restored from `planora.tasks.v1` when the app starts. When Supabase is configured, the app merges the local cache with the remote snapshot on startup (last-write-wins by `planora.savedAt` vs `updated_at`). Task timeline milestones are stored separately in `planora.taskMilestones.v1`. Every create, edit, deletion, completion, reorder, duration update, work-window update, milestone update, or progress adjustment immediately triggers a new save. Before writing the new task list, the last valid version is copied to `planora.tasks.backup.v1`, so corrupted or invalid primary data can fall back to a valid snapshot. Theme choice, per-day planner end times, and completed planner days are saved separately.

If June 5 is configured to end at `03:00`, the June 5 planner day runs from June 5 at 3:00 AM until June 6 at 3:00 AM. That means June 5 from midnight through 3:00 AM still belongs to June 4, while June 6 from midnight through 3:00 AM belongs to June 5. Pressing `Day completed` closes the active planner day early, moves unfinished work into incomplete tracking, and hides that date's tasks from the dashboard while keeping future-dated tasks visible.

Each task work window stores its own completion state and actual minutes worked. Its progress is actual minutes divided by the window duration. Overall task progress is weighted by time, so working 90 minutes in a two-hour window contributes 90 minutes toward the task total. These values auto-save with the task in LocalStorage.

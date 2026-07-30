# Supabase Setup Guide — Planora

This guide explains how to set up optional Supabase cloud sync for Planora.

**Planora is fully functional without Supabase.** All data is stored in LocalStorage. Supabase adds cross-device sync as a background enhancement.

---

## What Supabase provides

- Cross-device sync (same workspace ID shares data across browsers/devices)
- Realtime updates (changes on one device appear on another instantly)
- Cloud backup (data survives if LocalStorage is cleared)

---

## Prerequisites

- A free [Supabase account](https://supabase.com)
- Node.js 20.19 or newer
- Planora installed locally (`npm install`)

---

## Step 1 — Create a Supabase Project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click **New project**.
3. Choose an organization, enter a project name (e.g. `planora`), set a database password, and pick a region close to you.
4. Click **Create new project** and wait 1–2 minutes for provisioning.

---

## Step 2 — Apply the Database Schema

1. In your Supabase project, open **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Open `supabase/schema.sql` from this repo, copy the entire file, and paste it into the editor.
4. Click **Run** (or press `Ctrl+Enter` / `Cmd+Enter`).

This creates the `planner_data` table with:

| Column | Type | Description |
|---|---|---|
| `workspace_id` | `text` (primary key) | Shared ID across devices (`default` by default) |
| `tasks` | `jsonb` | Full task array |
| `milestones` | `jsonb` | Task milestone array |
| `library` | `jsonb` | Task library entries |
| `settings` | `jsonb` | Planner settings (day end times, completed days) |
| `theme` | `text` | `dark` or `light` |
| `updated_at` | `timestamptz` | Last save timestamp (used for merge conflict resolution) |

It also enables **Row Level Security** (RLS) with open anon-key policies (personal workspace — no login required).

**Verify:** Go to **Table Editor** → you should see `planner_data` (empty until first sync).

---

## Step 3 — Enable Realtime (for cross-device sync)

Realtime is required only if you want changes on one device to appear on another instantly.

**Option A — SQL (already in schema.sql):**

The schema includes:
```sql
alter publication supabase_realtime add table public.planner_data;
```

**Option B — Dashboard:**

1. Go to **Database → Replication** in the left sidebar.
2. Find `planner_data` in the table list.
3. Toggle **Realtime** on.

---

## Step 4 — Get API Credentials

1. Go to **Project Settings** (gear icon) → **API**.
2. Copy these two values:

| Dashboard field | `.env` variable |
|---|---|
| **Project URL** | `VITE_SUPABASE_URL` |
| **anon / public** key | `VITE_SUPABASE_ANON_KEY` |

> **Security:** Use the `anon` key only — never the `service_role` key. The anon key is safe to embed in a Vite app; RLS policies protect your data.

---

## Step 5 — Configure Environment Variables

In the project root, create a `.env` file:

**Windows (PowerShell):**
```powershell
copy .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Edit `.env`:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
VITE_PLANNER_WORKSPACE_ID=default
```

**Rules:**
- File must be named `.env` at the project root (next to `package.json`).
- Variable names must start with `VITE_` so Vite exposes them to the browser.
- `VITE_PLANNER_WORKSPACE_ID` defaults to `default` if omitted.
- Restart `npm run dev` after any `.env` change — Vite reads env vars only at startup.

---

## Step 6 — Verify the Connection

1. Start the dev server:
   ```bash
   npm run dev
   ```
2. Open `http://localhost:5173`.
3. Open DevTools → **Console** — there should be no `[plannerSync]` errors.
4. Create a task and wait ~1 second.
5. Open Supabase → **Table Editor** → `planner_data` — you should see one row with `workspace_id = default` and your task data.

---

## Cross-Device Sync

To sync across multiple browsers or devices:

1. Set the **same** `VITE_PLANNER_WORKSPACE_ID` value in `.env` on all devices.
2. Deploy to a shared URL (Vercel, etc.) or use the same local network.

> **Important:** Different workspace IDs = separate data rows = no sync.

---

## How Sync Works (Technical)

```text
Startup:
  loadPlannerData()     → LocalStorage (instant)
  → setIsReady(true)    → UI is immediately usable
  → fetchRemoteData()   → background Supabase fetch
      → if remote is newer → merge into state

Every edit:
  persistLocally()      → writes to LocalStorage immediately
  scheduleSave()        → debounced Supabase upsert (800 ms)

Reconnect (offline → online):
  flushSave()           → immediate push of current LocalStorage snapshot

Remote change (realtime):
  subscribePlannerData()  → receives postgres_changes event
    → isOwnEcho()         → suppresses own broadcasts
    → if remote is newer  → applyRemoteData() merges into state
```

---

## Deployment (Vercel)

When deploying to Vercel, add environment variables **before** building:

1. Vercel project → **Settings** → **Environment Variables**.
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `VITE_PLANNER_WORKSPACE_ID`.
3. Enable for **Production** (and **Preview** if desired).
4. **Redeploy** — existing builds do not pick up new env vars automatically.

> Vite bakes `VITE_*` variables into the JS bundle at build time. Changing env vars requires a new build.

---

## Testing

| Test | Expected result |
|---|---|
| Add a task → check Supabase Table Editor | Row appears within ~1 second |
| Go offline → add a task → come back online | Task syncs to Supabase on reconnect |
| Refresh the browser | All tasks restored from LocalStorage instantly |
| Open on a second device (same workspace ID) | Tasks sync in realtime |
| Supabase URL wrong / network down | App works locally; console shows `[plannerSync]` warning |
| Reset planner | Supabase row cleared; LocalStorage cleared; UI shows empty state |

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No cloud sync | Missing or wrong `.env` | Verify both vars; restart `npm run dev` |
| No Supabase requests in Network tab | Env vars not loaded | Check file is `.env` (not `.env.local`); restart dev server |
| `[plannerSync] Remote fetch failed` | Schema not applied or wrong URL | Re-run `supabase/schema.sql` in SQL Editor |
| `relation "planner_data" does not exist` | Schema step skipped | Run the full `supabase/schema.sql` |
| Row never appears in Table Editor | RLS policy missing | Re-run `supabase/schema.sql` (idempotent — safe to re-run) |
| Tasks don't match on second device | Different `VITE_PLANNER_WORKSPACE_ID` | Use the same ID in `.env` on all devices |
| Deployed site doesn't sync | Vercel env vars missing | Add vars in Vercel Settings → redeploy |
| Realtime not working | Table not in publication | Run `alter publication supabase_realtime add table public.planner_data;` |

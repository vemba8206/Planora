# Planora — Personal AI Planner & Activity Tracker

Planora is a continuous, scroll-driven personal productivity application built around **four workspaces** (`Planner`, `Study`, `Health`, `History`), one **centralized AI assistant**, and **local-first persistence** with optional Supabase background sync.

---

## Features

- **Scroll-Driven 4-Window Architecture**: `Planner`, `Study`, `Health`, and `History` live in one continuous vertically scrolling document with a floating top navigation dock, scroll-aware active state, and theme-aware `AnimatedAura` hovering background.
- **Dual Themes**:
  - **Light Mode**: *Editorial Cream & Neon Lime* (`#F8F7F1`, `#000000`, `#C5FF41`, Bricolage Grotesque + Outfit + IBM Plex Mono).
  - **Dark Mode**: *Obsidian Neon* (`#0A0A0D`, `#16161B`, `#8052FF`, `#FF1F7A`, Outfit + IBM Plex Mono).
- **Window 1 — Planner**:
  - Vertical hourly time-axis calendar (`06:00`–`23:00`) with Day and Week views, current-time indicator, overlap columns, drag-and-drop rescheduling, event locking, and manual CRUD.
  - College Timetable upload (Image, PDF, CSV, XLSX) with editable preview before saving, manual class creation, and per-date holiday / cancelled class overrides.
  - Central AI text & voice input (Web Speech API with editable transcript) that plans around fixed college classes, logs multi-category messages in one turn, and proposes schedules for confirmation.
- **Window 2 — Study**:
  - Genuine empty states (zero fictional presets or unsolicited problem recommendations).
  - **DSA**: problem count, optional problem names/topics/difficulty/duration/notes, topic breakdown, and 12-week consistency heatmap.
  - **Academics**: user-defined subjects and study session logs.
  - **Projects**: user-defined projects, deadlines, and progress logs.
- **Window 3 — Health**:
  - **Food & Nutrition**: meal logs with clearly labeled estimated calories/macros, optional user-defined calorie goal, 7-day intake trend, and immediate recalculation on edit/delete.
  - **Walking & Activity**: steps, distance (km), duration, and optional estimated calories.
  - **Workouts**: strength/cardio/mobility logs kept separate from calorie intake.
  - **On-Demand Suggestions**: explicit user-requested suggestions via the central AI (never auto-logged).
- **Window 4 — History**:
  - Date-based archive of tasks, study, projects, food, walking, and workouts, plus `Complete Day` / `Reopen` and protected `Erase All Data` in Settings.

---

## Technology Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4, GSAP 3, `@supabase/supabase-js`
- **Backend**: Python 3.10+, FastAPI, Uvicorn, HTTPX, Pydantic Settings (supports Gemini, Anthropic, or OpenAI server-side)
- **Persistence**: Browser `localStorage` (primary) + optional Supabase `planner_data` sync

---

## Project Structure

```text
Planora/
├── backend/
│   ├── main.py                  # FastAPI server (/health, /api/ai/process, /api/timetable/parse)
│   ├── requirements.txt
│   └── .env.example
├── docs/
│   └── IMPLEMENTATION_STATUS.md
├── src/
│   ├── api/llm.ts               # Backend AI & timetable client
│   ├── components/
│   │   ├── Background.tsx       # Theme-aware blurred hovering balls canvas
│   │   ├── CentralAIInput.tsx   # Text + voice AI input & proposed plan review
│   │   ├── NavigationDock.tsx   # Floating 4-destination top dock + theme + settings
│   │   ├── FloatingQuickInput.tsx # Floating quick-entry bar for Study/Health scroll
│   │   ├── SettingsModal.tsx    # Timezone, calorie goal, memory, Erase All Data
│   │   ├── TaskModal.tsx        # Add/edit event modal
│   │   ├── TimetableModal.tsx   # Timetable upload, editable preview & manual slots
│   │   └── Toast.tsx
│   ├── context/
│   │   └── PlanoraContext.tsx
│   ├── hooks/
│   │   ├── usePlannerSettings.ts
│   │   ├── useTaskLibrary.ts
│   │   ├── useTaskMilestones.ts
│   │   ├── useTasks.ts
│   │   └── useTheme.ts
│   ├── services/
│   │   ├── localStore.ts
│   │   └── plannerSync.ts
│   ├── utils/
│   │   ├── date.ts
│   │   └── tasks.ts
│   ├── views/
│   │   ├── SectionPlanner.tsx
│   │   ├── SectionStudy.tsx
│   │   ├── SectionHealth.tsx
│   │   └── SectionHistory.tsx
│   ├── api/
│   │   └── llm.ts
│   ├── types/
│   │   └── index.ts
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
└── vite.config.ts
```

---

## Environment Variables

### Frontend (`.env`)
- `VITE_BACKEND_URL` (default: `http://localhost:8000`)
- `VITE_SUPABASE_URL` (optional)
- `VITE_SUPABASE_ANON_KEY` (optional)

### Backend (`backend/.env`)
At least one provider key is required for live AI & multimodal timetable extraction:
- `GEMINI_API_KEY` or `GOOGLE_API_KEY` (recommended — supports text JSON mode + image/PDF timetable extraction)
- `ANTHROPIC_API_KEY` (optional)
- `OPENAI_API_KEY` (optional)
- `AI_PROVIDER=auto`

---

## Startup Commands (Windows PowerShell)

### Terminal 1 — Backend (`http://localhost:8000`)
```powershell
cd C:\Users\vemba\Desktop\Planora\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python main.py
```

### Terminal 2 — Frontend (`http://localhost:5173`)
```powershell
cd C:\Users\vemba\Desktop\Planora
npm install
npm run dev
```

Verify backend health at `http://localhost:8000/health`, then open `http://localhost:5173`.

---

## Vercel Deployment Requirements

### Frontend Environment Variables (Vercel Dashboard → Settings → Environment Variables)
| Variable | Value | Target |
|----------|-------|--------|
| `VITE_BACKEND_URL` | `https://your-backend.onrender.com` | All |
| `VITE_SUPABASE_URL` | (optional) `https://xyz.supabase.co` | All |
| `VITE_SUPABASE_ANON_KEY` | (optional) Your anon key | All |

### Backend CORS for Vercel
The backend accepts `CORS_ORIGINS` as:
- JSON array: `["https://planora.vercel.app"]`
- Comma-separated: `https://planora.vercel.app,https://myapp-git-main.vercel.app`
- Wildcard: `*` (allows all origins — fine since API has no credentials)

Vercel preview URLs follow pattern: `https://your-repo-git-main-username.vercel.app`
Production URLs: `https://your-app.vercel.app`

The backend automatically matches `https://*.vercel.app` via `allow_origin_regex`.

---

## Render Deployment Requirements

### Backend Service (via `backend/render.yaml`)
- **Runtime**: Python 3.11
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `python main.py`
- **Port**: Binds to `0.0.0.0` on `PORT` env var (Render sets this to 10000)

### Backend Environment Variables (Render Dashboard → Environment)
| Variable | Required | Notes |
|----------|----------|-------|
| `GEMINI_API_KEY` | Yes* | Primary provider for text + multimodal (PDF/image) |
| `ANTHROPIC_API_KEY` | No | Alternative for text + image |
| `OPENAI_API_KEY` | No | Alternative for text + image |
| `AI_PROVIDER` | No | `auto` (default), `gemini`, `anthropic`, `openai` |
| `GEMINI_MODEL` | No | Default: `gemini-2.5-flash` |
| `CORS_ORIGINS` | Yes | JSON array: `["https://planora.vercel.app"]` or comma-separated |

*At least one provider key is required for AI features.

### render.yaml
A `render.yaml` file is included at `backend/render.yaml` for Blueprint-style deployment. Connect the repository to Render, select the Blueprint, and it will provision the web service with the correct build/start commands and environment variable slots (secrets marked `sync: false` for you to fill in the dashboard).

## Known Limitations

- Speech-to-text uses the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), which is supported in Chromium/Edge and unavailable in browsers without Web Speech support (a clear fallback message is shown).
- Multimodal PDF/image timetable extraction requires `GEMINI_API_KEY` / `GOOGLE_API_KEY` or `ANTHROPIC_API_KEY` on the backend; CSV and `.xlsx` spreadsheets work with any configured provider.

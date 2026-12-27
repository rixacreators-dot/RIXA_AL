# RIXA AL

A polished Windows desktop voice assistant prototype built with Electron, React, TypeScript, Vite, Tailwind CSS, Lucide, and Framer Motion.

## Features implemented

- Responsive midnight-navy desktop UI
- Home, Apps, Tasks, History, and Settings screens
- English and Tamil language selection
- Browser Web Speech API voice input with text fallback
- Recognized-word preview and a fast local request planner
- Stop/cancel controls for voice listening and pending requests
- Electron main/preload architecture with `contextIsolation`, disabled `nodeIntegration`, and narrow IPC
- Electron Builder Windows NSIS packaging configuration
- Reduced-motion and basic keyboard/focus support
- Local submitted-request history with optional, user-triggered Supabase sync
- Supabase email magic-link sign-in and row-level-security migration
- Windows-only detection and allowlisted app launch for Excel, PowerPoint, Photoshop, Premiere Pro, Unity, Blender, and CorelDRAW
- Blender home-scene starter generation with procedural materials, lights, and camera, saved to a user-selected `.blend` path after review
- Fast local request matching for app-launch intents; unsupported requests are explicitly rejected instead of simulated

## Demo or setup-dependent features

- Recent activity examples remain demo data and are never uploaded.
- For Excel, PowerPoint, Photoshop, Premiere Pro, Unity, and CorelDRAW, only executable detection and opening the app are implemented. Editing documents, exporting, and other in-app automation are not implemented.
- Blender scene generation uses a fixed starter-home template; it is not general-purpose 3D modeling from arbitrary instructions.
- Live app detection/launch is available in the Windows Electron build, not the Vercel browser preview.
- Ollama and whisper.cpp are setup targets, not active integrations.
- Task history is stored in local browser storage, not SQLite.
- Supabase sync requires the SQL migration and the custom redirect URL below. Sync is off by default and requires a signed-in user plus an explicit sync action.

## Install and run

Prerequisites:

- Windows 10 or 11
- Node.js 20 or newer
- npm

```powershell
npm install
npm run dev
```

The Vite UI is available at `http://localhost:5173`. Electron opens automatically after Vite is ready.

To run only the browser UI:

```powershell
npm run dev:web
```

## Production build

```powershell
npm run build
npm run dist
```

The Windows installer is created in `release\RIXA-AL-Setup-<version>.exe`.

## Supabase setup

1. In the Supabase SQL Editor, run [`supabase/migrations/20261227000000_task_history.sql`](./supabase/migrations/20261227000000_task_history.sql). It creates a user-scoped `task_history` table with row-level security.
2. In **Authentication → URL Configuration → Redirect URLs**, allow both `rixaal://auth/callback` and `https://rixa-al.vercel.app`.
3. Enable email sign-in in **Authentication → Providers → Email**.
4. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project's URL and publishable key. Never use a service-role key in this desktop app.
5. Restart `npm run dev` (or rebuild the installer after setting environment values).
6. In RIXA AL **Settings → Supabase cloud sync**, request a magic link and open it on the same computer. Opt in to task-history sync, then choose **Sync local request history**.

Only requests explicitly submitted in the app are eligible for sync. Demo rows are never uploaded. Sync merges the signed-in user's cloud rows with local submitted requests; RLS prevents access to other users' rows. Email links rely on the installed app's `rixaal://` protocol registration.

## Security model

- Privileged operations belong in `electron/main.mjs`.
- The renderer must use only the typed API exposed by `electron/preload.mjs`.
- Add app actions to a validated allowlisted capability registry before execution.
- Never pass model output to `shell`, PowerShell, or `eval`.
- Restrict real file access to folders explicitly selected by the user.
- Never bypass Windows or application security prompts.

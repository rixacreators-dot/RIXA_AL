# RIXA AL

A Windows desktop voice assistant prototype with a React, TypeScript, and Vite frontend. Electron remains the current full-featured shell; an incremental PySide6 + Qt WebEngine shell is being introduced without replacing the UI.

## Features implemented

- Responsive midnight-navy desktop UI
- Home, Apps, Tasks, History, and Settings screens
- English and Tamil language selection
- Browser Web Speech API voice input with text fallback
- Recognized-word preview and a fast local request planner
- Stop/cancel controls for voice listening and pending requests
- Electron main/preload architecture with `contextIsolation`, disabled `nodeIntegration`, and narrow IPC
- Experimental PySide6 + Qt WebEngine shell that hosts the same built frontend and reports its shell through QWebChannel
- Electron Builder Windows NSIS packaging configuration
- Reduced-motion and basic keyboard/focus support
- Local submitted-request history with optional, user-triggered Supabase sync
- Supabase email magic-link sign-in and row-level-security migration
- Windows-only detection and allowlisted app launch for Excel, PowerPoint, Photoshop, Premiere Pro, Unity, Blender, and CorelDRAW
- Blender home-scene starter generation with procedural materials, lights, and camera, saved to a user-selected `.blend` path after review
- Local Ollama scene planning for Blender, using validated primitive/material/camera/light data and a fixed trusted generator script
- Fast local request matching for app-launch intents; unsupported requests are explicitly rejected instead of simulated

## Demo or setup-dependent features

- Recent activity examples remain demo data and are never uploaded.
- For Excel, PowerPoint, Photoshop, Premiere Pro, Unity, and CorelDRAW, only executable detection and opening the app are implemented. Editing documents, exporting, and other in-app automation are not implemented.
- Blender's local planner can create constrained scenes from cubes, spheres, cylinders, cones, tori, and planes. It is not general-purpose modeling and cannot perform every Blender operation.
- Ollama scene planning requires the Ollama Windows app and at least one downloaded local model. RIXA uses the first model reported by the local Ollama service. The browser preview cannot access Ollama or Blender.
- Live app detection/launch is available in the Windows Electron build, not the Vercel browser preview.
- whisper.cpp is a setup target, not an active integration.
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

## Experimental PySide6 desktop shell

The PySide6 shell is an incremental migration. It loads the existing production frontend through a loopback-only local server on a stable origin and preserves the RIXA AL UI. Existing app connectors, Ollama, Blender execution, and Supabase deep-link handling remain on the Electron shell until their Python equivalents are migrated and verified. Browser-local history in PySide6 is isolated from Electron history until the planned SQLite migration; neither store is overwritten.

Prerequisites: Python 3.12 or newer, Node.js, and npm.

```powershell
py -m pip install -r requirements-desktop.txt
npm run build
npm run desktop:pyside
```

The browser preview and `npm run dev` Electron development workflow remain available. The initial PySide6 shell only verifies its Qt WebChannel host connection; it does not yet expose privileged app actions.

For free local Blender scene planning, install and start Ollama, then download a model:

```powershell
ollama pull qwen2.5:3b
```

In RIXA AL, open **Settings → Local AI · Ollama** and choose **Check Ollama connection**. Submit a Blender creation request, choose **Plan with local AI**, review the proposed objects, and then choose a save location to create the `.blend` file. Only validated scene data reaches the bundled Blender script; model-generated code is never executed.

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

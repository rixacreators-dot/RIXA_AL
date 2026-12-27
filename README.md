# RIXA AL

A polished Windows desktop voice assistant prototype built with Electron, React, TypeScript, Vite, Tailwind CSS, Lucide, and Framer Motion.

## Features implemented

- Responsive midnight-navy desktop UI
- Home, Apps, Tasks, History, and Settings screens
- English and Tamil language selection
- Browser Web Speech API voice input with text fallback
- Recognized-word preview and typed action-plan flow
- Review dialog for actions that may create, overwrite, export, or share files
- Stop/cancel controls and demo undo messaging
- Honest app detection placeholders: no app is claimed as installed or connected
- Electron main/preload architecture with `contextIsolation`, disabled `nodeIntegration`, and narrow IPC
- Electron Builder Windows NSIS packaging configuration
- Reduced-motion and basic keyboard/focus support

## Demo or setup-dependent features

- App cards and history are clearly marked demo data.
- No real Excel, PowerPoint, Photoshop, Premiere Pro, Unity, CorelDRAW, Ollama, or whisper.cpp automation is claimed.
- A live Windows app scan and secure connector registry are not yet implemented.
- Task history currently uses UI state/local browser storage patterns and should be backed by SQLite before production use.
- Whisper.cpp and Ollama are optional setup targets, not active integrations.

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

To run only the web UI:

```powershell
npm run dev
```

## Production build

```powershell
npm run build
npm run dist
```

The Windows installer is created in `release\RIXA-AL-Setup-<version>.exe`.

## Security model

- Privileged operations belong in `electron/main.mjs`.
- The renderer must use only the typed API exposed by `electron/preload.mjs`.
- Add app actions to a validated allowlisted capability registry before execution.
- Never pass model output to `shell`, PowerShell, or `eval`.
- Restrict real file access to folders explicitly selected by the user.
- Never bypass Windows or application security prompts.

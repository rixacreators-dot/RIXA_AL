/// <reference types="vite/client" />

interface RixaAPI {
  getAppInfo: () => Promise<{ name: string; platform: string; isPackaged: boolean }>
  openExternal: (url: string) => Promise<boolean>
  scanApps: () => Promise<DetectedApp[]>
  launchApp: (appId: string) => Promise<{ ok: boolean; message: string }>
  createBlenderHomeScene: () => Promise<{
    ok: boolean
    cancelled: boolean
    message: string
    fileName?: string
  }>
  onAuthCallback: (callback: (url: string) => void) => () => void
}

interface DetectedApp {
  id: string
  name: string
  installed: boolean
  supported: boolean
  setup: string
}

interface Window {
  rixa?: RixaAPI
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

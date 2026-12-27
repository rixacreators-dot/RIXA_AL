/// <reference types="vite/client" />

interface RixaAPI {
  getAppInfo: () => Promise<{ name: string; platform: string; isPackaged: boolean }>
  openExternal: (url: string) => Promise<boolean>
  scanApps: () => Promise<DetectedApp[]>
  launchApp: (appId: string) => Promise<{ ok: boolean; message: string }>
  ollamaModels: () => Promise<{ ok: boolean; models: string[]; message?: string }>
  planBlenderScene: (request: string) => Promise<BlenderScenePlan>
  createBlenderHomeScene: () => Promise<{
    ok: boolean
    cancelled: boolean
    message: string
    fileName?: string
  }>
  createBlenderScene: (scenePlan: BlenderScenePlan) => Promise<{
    ok: boolean
    cancelled: boolean
    message: string
    fileName?: string
  }>
  onAuthCallback: (callback: (url: string) => void) => () => void
}

interface BlenderScenePlan {
  title: string
  objects: Array<{
    name: string
    shape: 'cube' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'plane'
    position: [number, number, number]
    dimensions: [number, number, number]
    color: [number, number, number]
    roughness: number
  }>
  camera: { position: [number, number, number]; lens: number }
  light: { position: [number, number, number]; color: [number, number, number]; energy: number }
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
  rixaHostInfo?: {
    name: string
    platform: string
    isDesktop: boolean
    shell: 'pyside6'
  }
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

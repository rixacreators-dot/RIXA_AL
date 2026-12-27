/// <reference types="vite/client" />

interface RixaAPI {
  getAppInfo: () => Promise<{ name: string; platform: string; isPackaged: boolean }>
  openExternal: (url: string) => Promise<boolean>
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

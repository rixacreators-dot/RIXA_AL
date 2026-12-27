/// <reference types="vite/client" />

interface RixaAPI {
  getAppInfo: () => Promise<{ name: string; platform: string; isPackaged: boolean }>
  openExternal: (url: string) => Promise<boolean>
}

interface Window {
  rixa?: RixaAPI
}

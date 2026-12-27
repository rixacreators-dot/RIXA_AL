import { contextBridge, ipcRenderer } from 'electron'

let pendingAuthUrl
const authListeners = new Set()

ipcRenderer.on('rixa:auth-callback', (_event, url) => {
  for (const listener of authListeners) listener(url)
  if (authListeners.size === 0) pendingAuthUrl = url
})

contextBridge.exposeInMainWorld('rixa', {
  getAppInfo: () => ipcRenderer.invoke('rixa:get-app-info'),
  openExternal: (url) => ipcRenderer.invoke('rixa:open-external', url),
  scanApps: () => ipcRenderer.invoke('rixa:scan-apps'),
  launchApp: (appId) => ipcRenderer.invoke('rixa:launch-app', appId),
  ollamaModels: () => ipcRenderer.invoke('rixa:ollama-models'),
  planBlenderScene: (request) => ipcRenderer.invoke('rixa:plan-blender-scene', request),
  createBlenderHomeScene: () => ipcRenderer.invoke('rixa:create-blender-home'),
  createBlenderScene: (scenePlan) => ipcRenderer.invoke('rixa:create-blender-scene', scenePlan),
  onAuthCallback: (callback) => {
    authListeners.add(callback)
    if (pendingAuthUrl) {
      callback(pendingAuthUrl)
      pendingAuthUrl = undefined
    }
    return () => authListeners.delete(callback)
  },
})

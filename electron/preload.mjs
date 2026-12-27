import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('rixa', {
  getAppInfo: () => ipcRenderer.invoke('rixa:get-app-info'),
  openExternal: (url) => ipcRenderer.invoke('rixa:open-external', url),
})

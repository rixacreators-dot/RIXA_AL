import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const protocolUrl = /^rixaal:\/\/auth\/callback(?:[/?#]|$)/i
let mainWindow
let pendingAuthUrl

function deliverAuthUrl(url) {
  if (!protocolUrl.test(url)) return
  if (!mainWindow || mainWindow.webContents.isLoading()) {
    pendingAuthUrl = url
    return
  }
  mainWindow.webContents.send('rixa:auth-callback', url)
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine) => {
    const url = commandLine.find((argument) => protocolUrl.test(argument))
    if (url) deliverAuthUrl(url)
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on('open-url', (event, url) => {
    event.preventDefault()
    deliverAuthUrl(url)
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 680,
    title: 'RIXA AL',
    backgroundColor: '#090d19',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingAuthUrl) {
      mainWindow.webContents.send('rixa:auth-callback', pendingAuthUrl)
      pendingAuthUrl = undefined
    }
  })

  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

ipcMain.handle('rixa:get-app-info', () => ({
  name: 'RIXA AL',
  platform: process.platform,
  isPackaged: app.isPackaged,
}))

ipcMain.handle('rixa:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
  await shell.openExternal(url)
  return true
})

if (hasSingleInstanceLock) {
  app.whenReady().then(() => {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('rixaal', process.execPath, [path.resolve(process.argv[1])])
    } else {
      app.setAsDefaultProtocolClient('rixaal')
    }
    createWindow()
    const initialAuthUrl = process.argv.find((argument) => protocolUrl.test(argument))
    if (initialAuthUrl) deliverAuthUrl(initialAuthUrl)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { spawn } from 'node:child_process'
import { rename, stat, unlink, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findInstalledApp, scanInstalledApps } from './appConnectors.mjs'
import { getOllamaModels, planBlenderScene, validateBlenderSceneSpec } from './blenderScene.mjs'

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

ipcMain.handle('rixa:scan-apps', () => scanInstalledApps())

ipcMain.handle('rixa:launch-app', async (_event, appId) => {
  if (typeof appId !== 'string') return { ok: false, message: 'Invalid app selection.' }
  const executable = await findInstalledApp(appId)
  if (!executable) return { ok: false, message: 'This app was not detected on this computer.' }
  const error = await shell.openPath(executable)
  if (error) return { ok: false, message: `Windows could not open the app: ${error}` }
  return { ok: true, message: 'Windows accepted the app launch request.' }
})

ipcMain.handle('rixa:ollama-models', async () => {
  try {
    return { ok: true, models: await getOllamaModels() }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not connect to Ollama.'
    return { ok: false, models: [], message }
  }
})

ipcMain.handle('rixa:plan-blender-scene', async (_event, request) => planBlenderScene(request))

ipcMain.handle('rixa:create-blender-home', async () => createBlenderFile({
  scriptName: 'blender-home-scene.py',
  title: 'Save Blender home scene',
  defaultName: 'RIXA-Home-Scene.blend',
  successMessage: 'Blender created and saved the starter home scene.',
}))

ipcMain.handle('rixa:create-blender-scene', async (_event, input) => {
  const sceneSpec = validateBlenderSceneSpec(input)
  const specPath = path.join(app.getPath('temp'), `rixa-scene-${randomUUID()}.json`)
  let result
  try {
    await writeFile(specPath, JSON.stringify(sceneSpec), { flag: 'wx' })
    result = await createBlenderFile({
      scriptName: 'blender-scene.py',
      title: 'Save Blender scene',
      defaultName: `${sceneSpec.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 70) || 'RIXA-Scene'}.blend`,
      environment: { RIXA_SCENE_SPEC: specPath },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Blender scene generation failed.'
    result = { ok: false, cancelled: false, message }
  }

  try {
    await unlink(specPath)
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.error('Could not remove temporary Blender scene plan', error)
      result.message = `${result.message} Temporary-plan cleanup failed: ${error.message}`
    }
  }
  return result
})

async function createBlenderFile({
  scriptName,
  title,
  defaultName,
  environment = {},
  successMessage = 'Blender created and saved the scene.',
}) {
  const executable = await findInstalledApp('blender')
  if (!executable) return { ok: false, cancelled: false, message: 'Blender was not detected on this computer.' }

  const selection = await dialog.showSaveDialog(mainWindow, {
    title,
    defaultPath: path.join(app.getPath('documents'), defaultName),
    buttonLabel: 'Create scene',
    properties: ['showOverwriteConfirmation'],
    filters: [{ name: 'Blender project', extensions: ['blend'] }],
  })
  if (selection.canceled || !selection.filePath) {
    return { ok: false, cancelled: true, message: 'Scene creation cancelled.' }
  }

  if (path.extname(selection.filePath).toLowerCase() !== '.blend') {
    return { ok: false, cancelled: false, message: 'Choose a filename ending in .blend.' }
  }
  const outputPath = selection.filePath
  const stagingPath = path.join(
    path.dirname(outputPath),
    `.${path.basename(outputPath)}.rixa-${randomUUID()}.blend`,
  )

  let result
  try {
    await runBlenderScript(executable, scriptName, stagingPath, environment)
    const stagedOutput = await stat(stagingPath)
    if (!stagedOutput.isFile() || stagedOutput.size < 1000) {
      throw new Error('Blender finished without creating a valid project file.')
    }
    await rename(stagingPath, outputPath)
    const output = await stat(outputPath)
    if (!output.isFile() || output.size < 1000) throw new Error('The saved Blender project could not be verified.')
    result = {
      ok: true,
      cancelled: false,
      fileName: path.basename(outputPath),
      message: successMessage,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Blender scene generation failed.'
    result = { ok: false, cancelled: false, message }
  }

  try {
    await unlink(stagingPath)
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.error('Could not remove temporary Blender scene file', error)
      result.message = `${result.message} Temporary-file cleanup failed: ${error.message}`
    }
  }
  return result
}

function runBlenderScript(executable, scriptName, outputPath, additionalEnvironment) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, scriptName)
    const childEnvironment = Object.fromEntries(
      ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']
        .filter((name) => process.env[name])
        .map((name) => [name, process.env[name]]),
    )
    const blender = spawn(executable, [
      '--background',
      '--factory-startup',
      '--python',
      scriptPath,
    ], {
      env: { ...childEnvironment, ...additionalEnvironment, RIXA_OUTPUT_FILE: outputPath },
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    })

    let stderr = ''
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      blender.kill()
    }, 120000)
    blender.stderr.setEncoding('utf8')
    blender.stderr.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-4000)
    })
    blender.once('error', (error) => {
      clearTimeout(timeout)
      reject(error)
    })
    blender.once('close', (code) => {
      clearTimeout(timeout)
      if (timedOut) {
        reject(new Error('Blender scene generation timed out.'))
      } else if (code !== 0) {
        reject(new Error(stderr.trim() || `Blender exited with code ${code}.`))
      } else {
        resolve()
      }
    })
  })
}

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

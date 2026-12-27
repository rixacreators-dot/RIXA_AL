import { execFile } from 'node:child_process'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const connectors = [
  {
    id: 'excel',
    name: 'Microsoft Excel',
    registryNames: ['EXCEL.EXE'],
    findCandidates: officeCandidates('EXCEL.EXE'),
    setup: 'Install Microsoft Excel or Microsoft 365.',
  },
  {
    id: 'powerpoint',
    name: 'Microsoft PowerPoint',
    registryNames: ['POWERPNT.EXE'],
    findCandidates: officeCandidates('POWERPNT.EXE'),
    setup: 'Install Microsoft PowerPoint or Microsoft 365.',
  },
  {
    id: 'photoshop',
    name: 'Adobe Photoshop',
    registryNames: ['Photoshop.exe'],
    findCandidates: adobeCandidates('Adobe Photoshop', 'Photoshop.exe'),
    setup: 'Install Adobe Photoshop.',
  },
  {
    id: 'premiere',
    name: 'Adobe Premiere Pro',
    registryNames: ['Adobe Premiere Pro.exe'],
    findCandidates: adobeCandidates('Adobe Premiere Pro', 'Adobe Premiere Pro.exe'),
    setup: 'Install Adobe Premiere Pro.',
  },
  {
    id: 'unity',
    name: 'Unity',
    registryNames: ['Unity.exe', 'Unity Hub.exe'],
    findCandidates: unityCandidates,
    setup: 'Install Unity Hub and a Unity Editor version.',
  },
  {
    id: 'blender',
    name: 'Blender',
    registryNames: ['blender.exe'],
    findCandidates: blenderCandidates,
    setup: 'Install Blender for Windows.',
  },
  {
    id: 'coreldraw',
    name: 'CorelDRAW',
    registryNames: ['CorelDRW.exe'],
    findCandidates: corelCandidates,
    setup: 'Install CorelDRAW Graphics Suite.',
  },
]

function programRoots(env = process.env) {
  return [...new Set([env.ProgramFiles, env['ProgramFiles(x86)']].filter(Boolean))]
}

function officeCandidates(executable) {
  return async (env) => programRoots(env).flatMap((root) => [
    path.join(root, 'Microsoft Office', 'root', 'Office16', executable),
    path.join(root, 'Microsoft Office', 'Office16', executable),
    path.join(root, 'Microsoft Office', 'root', 'Office15', executable),
  ])
}

function adobeCandidates(productFolder, executable) {
  return async (env) => {
    const candidates = []
    for (const root of programRoots(env)) {
      const adobeRoot = path.join(root, 'Adobe')
      for (const directory of await safeDirectories(adobeRoot)) {
        if (directory.toLowerCase().startsWith(productFolder.toLowerCase())) {
          candidates.push(path.join(adobeRoot, directory, executable))
        }
      }
    }
    return candidates
  }
}

async function unityCandidates(env) {
  const candidates = []
  for (const root of programRoots(env)) {
    const hubRoot = path.join(root, 'Unity', 'Hub', 'Editor')
    for (const version of await safeDirectories(hubRoot)) {
      candidates.push(path.join(hubRoot, version, 'Editor', 'Unity.exe'))
    }
    candidates.push(path.join(root, 'Unity Hub', 'Unity Hub.exe'))
  }
  return candidates
}

async function corelCandidates(env) {
  const candidates = []
  for (const root of programRoots(env)) {
    const corelRoot = path.join(root, 'Corel')
    for (const directory of await safeDirectories(corelRoot)) {
      if (directory.toLowerCase().startsWith('coreldraw graphics suite')) {
        candidates.push(path.join(corelRoot, directory, 'Programs64', 'CorelDRW.exe'))
        candidates.push(path.join(corelRoot, directory, 'Programs', 'CorelDRW.exe'))
      }
    }
  }
  return candidates
}

async function blenderCandidates(env) {
  const candidates = []
  const roots = [
    ...programRoots(env),
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs') : null,
  ].filter(Boolean)
  for (const root of roots) {
    const blenderRoot = path.join(root, 'Blender Foundation')
    for (const directory of await safeDirectories(blenderRoot)) {
      if (directory.toLowerCase().startsWith('blender')) {
        candidates.push(path.join(blenderRoot, directory, 'blender.exe'))
      }
    }
    candidates.push(path.join(blenderRoot, 'Blender', 'blender.exe'))
  }
  return candidates
}

async function safeDirectories(directory) {
  try {
    return (await readdir(directory, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return []
    throw error
  }
}

export function parseRegistryAppPath(output) {
  const match = output.match(/REG_SZ\s+(.+)/i)
  if (!match) return null
  const value = match[1].trim().replace(/^"|"$/g, '')
  return value || null
}

async function registryAppPaths(registryName) {
  const keys = [
    `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${registryName}`,
    `HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${registryName}`,
    `HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${registryName}`,
  ]
  const values = await Promise.all(keys.map(async (key) => {
    try {
      const { stdout } = await execFileAsync('reg.exe', ['query', key, '/ve'], {
        windowsHide: true,
        encoding: 'utf8',
      })
      return parseRegistryAppPath(stdout)
    } catch (error) {
      const message = String(error?.stderr ?? error?.message ?? '')
      if (error?.code === 1 && /unable to find|cannot find/i.test(message)) return null
      throw error
    }
  }))
  return values.filter(Boolean)
}

async function existingFile(candidates) {
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate)).isFile()) return candidate
    } catch (error) {
      if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error
    }
  }
  return null
}

async function findExecutable(connector) {
  const registered = await Promise.all(connector.registryNames.map(registryAppPaths))
  const defaults = await connector.findCandidates(process.env)
  return existingFile([...registered.flat(), ...defaults])
}

export async function scanInstalledApps(platform = process.platform) {
  if (platform !== 'win32') {
    return connectors.map(({ id, name }) => ({
      id,
      name,
      installed: false,
      supported: false,
      setup: 'App detection and launch are currently supported on Windows only.',
    }))
  }

  return Promise.all(connectors.map(async ({ id, name, setup, ...connector }) => ({
    id,
    name,
    installed: Boolean(await findExecutable(connector)),
    supported: true,
    setup,
  })))
}

export async function findInstalledApp(appId, platform = process.platform) {
  if (platform !== 'win32') throw new Error('App launch is supported on Windows only')
  const connector = connectors.find((item) => item.id === appId)
  if (!connector) throw new Error('This app is not in the supported-app allowlist')
  return findExecutable(connector)
}

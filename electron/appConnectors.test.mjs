import assert from 'node:assert/strict'
import test from 'node:test'
import { findInstalledApp, parseRegistryAppPath, scanInstalledApps } from './appConnectors.mjs'

test('parses an executable path from a Windows App Paths registry value', () => {
  assert.equal(
    parseRegistryAppPath('HKEY_LOCAL_MACHINE\\App Paths\\EXCEL.EXE\n    (Default)    REG_SZ    "C:\\Program Files\\Office\\EXCEL.EXE"\n'),
    'C:\\Program Files\\Office\\EXCEL.EXE',
  )
})

test('returns no path when the App Paths key has no executable value', () => {
  assert.equal(parseRegistryAppPath('HKEY_LOCAL_MACHINE\\App Paths\\EXCEL.EXE\n'), null)
})

test('reports Windows app detection as unsupported on other platforms', async () => {
  const result = await scanInstalledApps('darwin')
  assert.ok(result.length > 0)
  assert.ok(result.every((app) => !app.installed && !app.supported))
})

test('rejects app ids outside the launch allowlist', async () => {
  await assert.rejects(
    findInstalledApp('unlisted-app', 'win32'),
    /not in the supported-app allowlist/,
  )
})

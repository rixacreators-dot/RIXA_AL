export const appCatalog = [
  { id: 'excel', name: 'Microsoft Excel', aliases: ['excel', 'எக்செல்'], setup: 'Install Microsoft Excel or Microsoft 365.' },
  { id: 'powerpoint', name: 'Microsoft PowerPoint', aliases: ['powerpoint', 'power point', 'பவர்பாயிண்ட்'], setup: 'Install Microsoft PowerPoint or Microsoft 365.' },
  { id: 'photoshop', name: 'Adobe Photoshop', aliases: ['photoshop', 'போட்டோஷாப்'], setup: 'Install Adobe Photoshop.' },
  { id: 'blender', name: 'Blender', aliases: ['blender', 'பிளெண்டர்'], setup: 'Install Blender for Windows.' },
  { id: 'premiere', name: 'Adobe Premiere Pro', aliases: ['premiere', 'பிரீமியர்'], setup: 'Install Adobe Premiere Pro.' },
  { id: 'unity', name: 'Unity', aliases: ['unity', 'யூனிட்டி'], setup: 'Install Unity Hub and a Unity Editor version.' },
  { id: 'coreldraw', name: 'CorelDRAW', aliases: ['coreldraw', 'corel draw', 'கோரல் டிரா'], setup: 'Install CorelDRAW Graphics Suite.' },
]

function matchesAlias(request, alias) {
  if (/^[a-z0-9 ]+$/i.test(alias)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`\\b${escaped}\\b`, 'i').test(request)
  }
  return request.includes(alias)
}

export function createTaskProposal(request, id) {
  const normalized = request.toLocaleLowerCase()
  const app = appCatalog.find((candidate) =>
    candidate.aliases.some((alias) => matchesAlias(normalized, alias)),
  )
  const requestsLaunch = /\b(open|launch|start|run)\b/i.test(request)
    || /திற|திறக்க|திறந்து/.test(request)
  const requestsHomeScene = /\b(create|make|build|generate)\b/i.test(request)
    && /\b(home|house|home model|house model)\b/i.test(request)
  const requestsScene = /\b(create|make|build|design|generate|model)\b/i.test(request)
    || /உருவாக்க|செய்|செய்ய|வடிவமை/.test(request)

  if (app?.id === 'blender' && requestsHomeScene) {
    return {
      id,
      request,
      mode: 'create-blender-home',
      appId: app.id,
      explanation: 'Create a starter Blender scene with a home model, materials, lighting, and camera.',
    }
  }

  if (app?.id === 'blender' && requestsScene) {
    return {
      id,
      request,
      mode: 'create-blender-scene',
      appId: app.id,
      explanation: 'Ask the local model for a constrained Blender scene plan, review it, then save a .blend file.',
    }
  }

  if (app && requestsLaunch) {
    return {
      id,
      request,
      mode: 'launch',
      appId: app.id,
      explanation: `The only verified action for ${app.name} is opening the installed app.`,
    }
  }

  return {
    id,
    request,
    mode: 'unsupported',
    appId: app?.id ?? null,
    explanation: app
      ? `This connector can open ${app.name}, but cannot safely perform that in-app task yet.`
      : 'No supported app action matched this request. You can still use text input, but no action was run.',
  }
}

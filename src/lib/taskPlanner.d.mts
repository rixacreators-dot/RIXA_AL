export interface TaskProposal {
  id: string
  request: string
  mode: 'launch' | 'create-blender-home' | 'create-blender-scene' | 'unsupported'
  appId: string | null
  explanation: string
  launchRequested?: boolean
  sceneCreated?: boolean
  resultFileName?: string
  scenePlan?: BlenderScenePlan
}

export interface BlenderScenePlan {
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

export interface AppDefinition {
  id: string
  name: string
  aliases: string[]
  setup: string
}

export const appCatalog: AppDefinition[]
export function createTaskProposal(request: string, id: string): TaskProposal

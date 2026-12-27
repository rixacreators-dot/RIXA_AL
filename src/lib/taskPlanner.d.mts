export interface TaskProposal {
  id: string
  request: string
  mode: 'launch' | 'create-blender-home' | 'unsupported'
  appId: string | null
  explanation: string
  launchRequested?: boolean
  sceneCreated?: boolean
  resultFileName?: string
}

export interface AppDefinition {
  id: string
  name: string
  aliases: string[]
  setup: string
}

export const appCatalog: AppDefinition[]
export function createTaskProposal(request: string, id: string): TaskProposal

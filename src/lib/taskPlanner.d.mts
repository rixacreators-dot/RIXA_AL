export interface TaskProposal {
  id: string
  request: string
  mode: 'launch' | 'unsupported'
  appId: string | null
  explanation: string
  launchRequested?: boolean
}

export interface AppDefinition {
  id: string
  name: string
  aliases: string[]
  setup: string
}

export const appCatalog: AppDefinition[]
export function createTaskProposal(request: string, id: string): TaskProposal

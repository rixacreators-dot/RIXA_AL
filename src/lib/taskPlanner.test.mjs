import assert from 'node:assert/strict'
import test from 'node:test'
import { createTaskProposal } from './taskPlanner.mjs'

test('matches English app-launch requests to the allowlist', () => {
  assert.deepEqual(createTaskProposal('Open Excel', 'request-1'), {
    id: 'request-1',
    request: 'Open Excel',
    mode: 'launch',
    appId: 'excel',
    explanation: 'The only verified action for Microsoft Excel is opening the installed app.',
  })
})

test('matches Tamil app-launch requests', () => {
  const proposal = createTaskProposal('எக்செல் திற', 'request-2')
  assert.equal(proposal.mode, 'launch')
  assert.equal(proposal.appId, 'excel')
})

test('does not execute unsupported in-app or unknown requests', () => {
  assert.equal(createTaskProposal('Delete an Excel workbook', 'request-3').mode, 'unsupported')
  assert.equal(createTaskProposal('Open an unknown app', 'request-4').mode, 'unsupported')
  assert.equal(createTaskProposal('Open the community page', 'request-5').appId, null)
})

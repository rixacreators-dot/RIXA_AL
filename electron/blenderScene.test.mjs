import assert from 'node:assert/strict'
import test from 'node:test'
import { getOllamaModels, planBlenderScene, validateBlenderSceneSpec } from './blenderScene.mjs'

const validScene = {
  title: 'Lantern',
  objects: [{
    name: 'Lantern body',
    shape: 'cube',
    position: [0, 0, 1],
    dimensions: [1, 1, 2],
    color: [0.3, 0.2, 0.1],
    roughness: 0.7,
  }],
  camera: { position: [8, -10, 7], lens: 50 },
  light: { position: [2, -4, 8], color: [1, 0.9, 0.8], energy: 1200 },
}

test('validates and normalizes a constrained Blender scene plan', () => {
  assert.deepEqual(validateBlenderSceneSpec(validScene), validScene)
})

test('rejects unsupported shapes and out-of-range scene values', () => {
  assert.throws(() => validateBlenderSceneSpec({
    ...validScene,
    objects: [{ ...validScene.objects[0], shape: 'script' }],
  }), /unsupported shape/)
  assert.throws(() => validateBlenderSceneSpec({
    ...validScene,
    camera: { ...validScene.camera, position: [100, 0, 0] },
  }), /Camera position/)
})

test('lists local Ollama models without contacting an external service', async () => {
  const models = await getOllamaModels(async (url) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/tags')
    return { ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }] }) }
  })
  assert.deepEqual(models, ['qwen2.5:3b'])
})

test('turns a local Ollama JSON response into a validated scene plan', async () => {
  const calls = []
  const fakeFetch = async (url, options) => {
    calls.push({ url, options })
    if (url.endsWith('/api/tags')) {
      return { ok: true, json: async () => ({ models: [{ name: 'qwen2.5:3b' }] }) }
    }
    return { ok: true, json: async () => ({ message: { content: JSON.stringify(validScene) } }) }
  }
  const plan = await planBlenderScene('Create a lantern', fakeFetch)
  assert.equal(plan.title, 'Lantern')
  assert.equal(calls.length, 2)
  assert.ok(calls.every((call) => call.url.startsWith('http://127.0.0.1:11434/')))
  assert.equal(JSON.parse(calls[1].options.body).model, 'qwen2.5:3b')
})

test('rejects model output that is not a valid scene plan', async () => {
  const fakeFetch = async (url) => url.endsWith('/api/tags')
    ? { ok: true, json: async () => ({ models: [{ name: 'local-model' }] }) }
    : { ok: true, json: async () => ({ message: { content: '{"objects":[]}' } }) }
  await assert.rejects(planBlenderScene('Create a lantern', fakeFetch), /between 1 and 24 objects/)
})

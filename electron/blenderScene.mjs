const shapes = new Set(['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane'])

function finiteVector(value, length, min, max, label) {
  if (!Array.isArray(value) || value.length !== length
    || value.some((number) => typeof number !== 'number' || !Number.isFinite(number) || number < min || number > max)) {
    throw new Error(`${label} must contain ${length} numbers between ${min} and ${max}.`)
  }
  return value
}

function boundedText(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error(`${label} must be a non-empty string of at most ${maxLength} characters.`)
  }
  return value.trim()
}

export function validateBlenderSceneSpec(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The local model did not return a scene object.')
  }
  if (!Array.isArray(value.objects) || value.objects.length < 1 || value.objects.length > 24) {
    throw new Error('A Blender scene must contain between 1 and 24 objects.')
  }

  const objects = value.objects.map((item, index) => {
    if (!item || typeof item !== 'object' || !shapes.has(item.shape)) {
      throw new Error(`Object ${index + 1} has an unsupported shape.`)
    }
    const dimensions = finiteVector(item.dimensions, 3, 0.1, 20, `Object ${index + 1} dimensions`)
    const color = finiteVector(item.color, 3, 0, 1, `Object ${index + 1} color`)
    if (typeof item.roughness !== 'number' || !Number.isFinite(item.roughness)
      || item.roughness < 0.05 || item.roughness > 1) {
      throw new Error(`Object ${index + 1} roughness must be between 0.05 and 1.`)
    }
    return {
      name: boundedText(item.name, `Object ${index + 1} name`, 60),
      shape: item.shape,
      position: finiteVector(item.position, 3, -20, 20, `Object ${index + 1} position`),
      dimensions,
      color,
      roughness: item.roughness,
    }
  })

  if (!value.camera || typeof value.camera !== 'object') {
    throw new Error('The scene plan must include a camera.')
  }
  if (typeof value.camera.lens !== 'number' || !Number.isFinite(value.camera.lens)
    || value.camera.lens < 18 || value.camera.lens > 100) {
    throw new Error('Camera lens must be between 18 and 100 mm.')
  }

  if (!value.light || typeof value.light !== 'object') {
    throw new Error('The scene plan must include a light.')
  }
  if (typeof value.light.energy !== 'number' || !Number.isFinite(value.light.energy)
    || value.light.energy < 10 || value.light.energy > 5000) {
    throw new Error('Light energy must be between 10 and 5000.')
  }

  return {
    title: boundedText(value.title, 'Scene title', 80),
    objects,
    camera: {
      position: finiteVector(value.camera.position, 3, -50, 50, 'Camera position'),
      lens: value.camera.lens,
    },
    light: {
      position: finiteVector(value.light.position, 3, -50, 50, 'Light position'),
      color: finiteVector(value.light.color, 3, 0, 1, 'Light color'),
      energy: value.light.energy,
    },
  }
}

export async function getOllamaModels(fetchImpl = fetch) {
  let response
  try {
    response = await fetchImpl('http://127.0.0.1:11434/api/tags', {
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    throw new Error('Ollama is not responding at 127.0.0.1:11434. Start Ollama and try again.')
  }
  if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status} while listing models.`)
  const result = await response.json()
  if (!Array.isArray(result.models)) throw new Error('Ollama returned an invalid model list.')
  return result.models
    .map((model) => model?.name)
    .filter((name) => typeof name === 'string' && name.length > 0)
}

export async function planBlenderScene(request, fetchImpl = fetch) {
  if (typeof request !== 'string' || !request.trim() || request.length > 2000) {
    throw new Error('Enter a Blender request of at most 2000 characters.')
  }
  const models = await getOllamaModels(fetchImpl)
  if (models.length === 0) throw new Error('No local Ollama models are installed. Install a model, then retry.')

  let response
  try {
    response = await fetchImpl('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        model: models[0],
        stream: false,
        format: 'json',
        messages: [
          {
            role: 'system',
            content: [
              'Convert the user request into a simple Blender scene plan.',
              'Return only a JSON object with title, objects, camera, and light.',
              'Each object requires name, shape, position, dimensions, color, and roughness.',
              'Shapes allowed: cube, sphere, cylinder, cone, torus, plane.',
              'Use at most 24 objects. Positions must be -20..20, dimensions 0.1..20, RGB color 0..1, roughness 0.05..1.',
              'Camera requires position (-50..50) and lens (18..100). Light requires position (-50..50), RGB color (0..1), energy (10..5000).',
              'Use only these scene values. Do not return code, scripts, file paths, or instructions.',
              'Make a useful visually composed scene from the request. The user will review this plan before it runs.',
            ].join(' '),
          },
          { role: 'user', content: request.trim() },
        ],
      }),
    })
  } catch {
    throw new Error('The local model did not respond in time. Check Ollama and retry.')
  }
  if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status} while planning the scene.`)
  const result = await response.json()
  const content = result?.message?.content
  if (typeof content !== 'string') throw new Error('Ollama returned no scene plan.')
  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('Ollama returned invalid JSON. Try a more specific Blender request.')
  }
  return validateBlenderSceneSpec(parsed)
}

import fs from 'node:fs/promises'
import path from 'node:path'

export const DEFAULT_USER_AGENT =
  'mcp-openai-image/0.1.0 (Node.js; OpenAI-compatible MCP client)'

const IMAGE_B64_KEYS = ['b64_json', 'b64', 'base64', 'image_base64', 'imageBase64']
const IMAGE_URL_KEYS = ['url', 'image_url', 'imageUrl', 'image']
const IMAGE_REVISED_KEYS = ['revised_prompt', 'revisedPrompt']

const IMAGE_MODEL_HINT_RE =
  /(gpt-image|dall-e|flux|imagen|seedream|ideogram|kolors|stable-diffusion|sdxl|sd3|midjourney|dreamshaper|novelai|banana|recraft|qwen-image|hidream|image)/i

function asRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function pickString(record, keys) {
  for (const key of keys) {
    const val = record[key]
    if (typeof val === 'string' && val.trim() !== '') {
      return val.trim()
    }
  }
  return ''
}

export function normalizeBaseUrl(rawBaseUrl) {
  const cleaned = (rawBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '')
  if (/\/v1$/i.test(cleaned)) return cleaned
  return `${cleaned}/v1`
}

export function normalizeImageEntry(entry) {
  if (typeof entry === 'string') {
    const value = entry.trim()
    if (!value) return null
    if (/^https?:\/\//i.test(value)) return { url: value }
    if (value.startsWith('data:')) {
      const comma = value.indexOf(',')
      if (comma < 0) return null
      const b64 = value.slice(comma + 1).trim()
      return b64 ? { b64 } : null
    }
    return { b64: value }
  }

  const record = asRecord(entry)
  if (Object.keys(record).length === 0) return null

  const b64 = pickString(record, IMAGE_B64_KEYS)
  let url = pickString(record, IMAGE_URL_KEYS)
  const revisedPrompt = pickString(record, IMAGE_REVISED_KEYS)

  if (!b64 && !url) {
    const nested = asRecord(record.image)
    url = pickString(nested, ['url', 'b64_json'])
  }
  if (!b64 && !url) return null

  const item = {}
  if (b64) item.b64 = b64
  if (url) item.url = url
  if (revisedPrompt) item.revisedPrompt = revisedPrompt
  return item
}

export function normalizeGatewayImageResponse(payload) {
  const root = asRecord(payload)
  const usage = asRecord(root.usage)
  const buckets = [
    root.data,
    root.images,
    root.output,
    root.results,
    root.artifacts,
    root.result,
  ]

  for (const bucket of buckets) {
    let entries = []
    if (Array.isArray(bucket)) {
      entries = bucket
    } else if (bucket && typeof bucket === 'object') {
      const rec = asRecord(bucket)
      for (const key of ['data', 'images', 'items', 'output', 'results']) {
        if (Array.isArray(rec[key])) {
          entries = rec[key]
          break
        }
      }
    }
    if (entries.length > 0) {
      const items = entries.map(normalizeImageEntry).filter(Boolean)
      if (items.length > 0) return { items, usage }
    }
  }

  const single = normalizeImageEntry(root)
  return { items: single ? [single] : [], usage }
}

async function parseError(response, url) {
  let detail = response.statusText || `HTTP ${response.status}`
  try {
    const text = await response.text()
    if (text) {
      try {
        const parsed = asRecord(JSON.parse(text))
        const err = asRecord(parsed.error)
        detail =
          pickString(err, ['message']) ||
          pickString(parsed, ['message', 'detail']) ||
          text.slice(0, 300)
      } catch {
        detail = text.slice(0, 300)
      }
    }
  } catch {
    // ignore read error
  }
  return new Error(`Gateway error (${response.status}) at ${url}: ${detail}`)
}

function guessMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  return 'image/png'
}

function detectExtension(buffer, fallback = '.png') {
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return '.png'
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp'
  }
  return fallback
}

export async function resolveImageBytes(item, fetchImpl = globalThis.fetch) {
  if (item.b64) {
    const clean = item.b64.includes(',') && item.b64.startsWith('data:')
      ? item.b64.slice(item.b64.indexOf(',') + 1)
      : item.b64
    return Buffer.from(clean, 'base64')
  }
  if (item.url) {
    const res = await fetchImpl(item.url, {
      headers: { 'User-Agent': DEFAULT_USER_AGENT },
    })
    if (!res.ok) {
      throw new Error(`Failed to download generated image (${res.status}): ${item.url}`)
    }
    return Buffer.from(await res.arrayBuffer())
  }
  throw new Error('Image item contains neither base64 data nor URL.')
}

export async function saveImageItems(items, outputDir, prefix, fetchImpl = globalThis.fetch) {
  const resolvedDir = path.resolve(outputDir || process.cwd())
  await fs.mkdir(resolvedDir, { recursive: true })
  const safePrefix = (prefix || `img-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_')
  const saved = []

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    const bytes = await resolveImageBytes(item, fetchImpl)
    const ext = detectExtension(bytes)
    const suffix = items.length > 1 ? `-${String(i + 1).padStart(2, '0')}` : ''
    const filePath = path.join(resolvedDir, `${safePrefix}${suffix}${ext}`)
    await fs.writeFile(filePath, bytes)
    saved.push({
      path: filePath,
      bytes: bytes.length,
      ...(item.url ? { url: item.url } : {}),
      ...(item.revisedPrompt ? { revisedPrompt: item.revisedPrompt } : {}),
    })
  }
  return saved
}

export class OpenAIImageClient {
  constructor(options = {}) {
    this.apiKey = (options.apiKey || '').trim()
    this.baseUrl = normalizeBaseUrl(options.baseUrl)
    this.defaultModel = (options.defaultModel || 'gpt-image-2.6-lite').trim()
    this.fetchImpl = options.fetchImpl || globalThis.fetch
    this.timeoutMs = options.timeoutMs || 180_000
  }

  requireApiKey() {
    if (!this.apiKey) {
      throw new Error(
        'OPENAI_API_KEY is not set. Configure OPENAI_API_KEY and OPENAI_BASE_URL in your MCP client config. ' +
          'Example OpenAI-compatible gateway: https://api.66code.cc/v1 (pricing: https://api.66code.cc/api/v1/pricing/models).'
      )
    }
  }

  async generate(params) {
    this.requireApiKey()
    const url = `${this.baseUrl}/images/generations`
    const body = {
      model: (params.model || this.defaultModel).trim(),
      prompt: params.prompt,
      n: params.n ?? 1,
      size: params.size || '1024x1024',
    }
    if (params.quality) body.quality = params.quality
    if (params.aspect_ratio) body.aspect_ratio = params.aspect_ratio
    if (params.response_format) body.response_format = params.response_format

    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': DEFAULT_USER_AGENT,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) throw await parseError(response, url)
    const normalized = normalizeGatewayImageResponse(await response.json())
    if (normalized.items.length === 0) {
      throw new Error(`Gateway returned 200 but no image items were found in response from ${url}`)
    }
    return normalized
  }

  async edit(params) {
    this.requireApiKey()
    const url = `${this.baseUrl}/images/edits`
    const form = new FormData()
    form.append('model', (params.model || this.defaultModel).trim())
    form.append('prompt', params.prompt)

    const imageBuffer = await fs.readFile(params.image_path)
    const imageName = path.basename(params.image_path)
    form.append('image', new Blob([imageBuffer], { type: guessMimeType(imageName) }), imageName)

    if (params.mask_path) {
      const maskBuffer = await fs.readFile(params.mask_path)
      const maskName = path.basename(params.mask_path)
      form.append('mask', new Blob([maskBuffer], { type: guessMimeType(maskName) }), maskName)
    }
    if (params.n !== undefined) form.append('n', String(params.n))
    if (params.size) form.append('size', params.size)
    if (params.quality) form.append('quality', params.quality)
    if (params.response_format) form.append('response_format', params.response_format)

    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'User-Agent': DEFAULT_USER_AGENT,
      },
      body: form,
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) throw await parseError(response, url)
    const normalized = normalizeGatewayImageResponse(await response.json())
    if (normalized.items.length === 0) {
      throw new Error(`Gateway returned 200 but no edited image items were found from ${url}`)
    }
    return normalized
  }

  async listImageModels() {
    this.requireApiKey()
    const url = `${this.baseUrl}/models`
    const response = await this.fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'User-Agent': DEFAULT_USER_AGENT,
      },
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) throw await parseError(response, url)
    const payload = asRecord(await response.json())
    const rawList = Array.isArray(payload.data)
      ? payload.data
      : Array.isArray(payload.models)
        ? payload.models
        : []

    const ids = rawList
      .map((entry) => (typeof entry === 'string' ? entry.trim() : pickString(asRecord(entry), ['id', 'name'])))
      .filter(Boolean)

    const imageModels = ids.filter((id) => IMAGE_MODEL_HINT_RE.test(id))
    return {
      total_models: ids.length,
      image_models: imageModels.sort(),
    }
  }
}

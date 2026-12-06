import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { OpenAIImageClient, normalizeGatewayImageResponse } from '../src/client.mjs'
import { createMcpHandler } from '../src/mcp.mjs'

// Minimal valid 1x1 PNG bytes
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII='

test('normalizeGatewayImageResponse handles standard b64_json, nested images, and data URI', () => {
  const a = normalizeGatewayImageResponse({
    data: [{ b64_json: TINY_PNG_BASE64, revised_prompt: 'clean icon' }],
  })
  assert.equal(a.items.length, 1)
  assert.equal(a.items[0].b64, TINY_PNG_BASE64)
  assert.equal(a.items[0].revisedPrompt, 'clean icon')

  const b = normalizeGatewayImageResponse({
    output: { images: [`data:image/png;base64,${TINY_PNG_BASE64}`] },
  })
  assert.equal(b.items.length, 1)
  assert.equal(b.items[0].b64, TINY_PNG_BASE64)
})

test('MCP initialize, tools/list, generate_image, edit_image, batch_generate_images, and list_image_models', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-openai-image-test-'))
  const calls = []

  const mockFetch = async (url, init) => {
    calls.push({ url, method: init?.method, headers: init?.headers })
    if (url.endsWith('/v1/models')) {
      return new Response(
        JSON.stringify({
          data: [
            { id: 'claude-sonnet-5-5' },
            { id: 'gpt-image-2.6-lite' },
            { id: 'gpt-image-2.5' },
            { id: 'FLUX.2-Pro' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }
    if (url.endsWith('/v1/images/generations')) {
      return new Response(
        JSON.stringify({
          data: [{ b64_json: TINY_PNG_BASE64, revised_prompt: 'mocked prompt' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }
    if (url.endsWith('/v1/images/edits')) {
      assert.ok(init.body instanceof FormData)
      return new Response(
        JSON.stringify({
          data: [{ url: 'https://cdn.example.test/edited.png' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }
    if (url === 'https://cdn.example.test/edited.png') {
      return new Response(Buffer.from(TINY_PNG_BASE64, 'base64'), { status: 200 })
    }
    return new Response('Not found', { status: 404 })
  }

  const client = new OpenAIImageClient({
    apiKey: 'sk-test-key',
    baseUrl: 'https://api.66code.cc',
    defaultModel: 'gpt-image-2.6-lite',
    fetchImpl: mockFetch,
  })
  const handler = createMcpHandler({ client, defaultOutputDir: tmpDir })

  // 1. initialize
  const initRes = await handler({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05' },
  })
  assert.equal(initRes.result.serverInfo.name, 'mcp-openai-image')

  // 2. tools/list
  const listRes = await handler({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  assert.equal(listRes.result.tools.length, 4)

  // 3. list_image_models
  const modelsRes = await handler({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'list_image_models', arguments: {} },
  })
  const modelsJson = JSON.parse(modelsRes.result.content[0].text)
  assert.equal(modelsJson.total_models, 4)
  assert.deepEqual(modelsJson.image_models, ['FLUX.2-Pro', 'gpt-image-2.5', 'gpt-image-2.6-lite'])

  // 4. generate_image
  const genRes = await handler({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: {
      name: 'generate_image',
      arguments: { prompt: 'minimalist app icon', filename_prefix: 'hero' },
    },
  })
  const genJson = JSON.parse(genRes.result.content[0].text)
  assert.equal(genJson.count, 1)
  assert.ok(genJson.files[0].path.endsWith('hero.png'))
  const stat = await fs.stat(genJson.files[0].path)
  assert.ok(stat.size > 0)

  // 5. edit_image (using generated file as input)
  const editRes = await handler({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: {
      name: 'edit_image',
      arguments: {
        image_path: genJson.files[0].path,
        prompt: 'change background to dark slate',
        filename_prefix: 'hero-dark',
      },
    },
  })
  const editJson = JSON.parse(editRes.result.content[0].text)
  assert.equal(editJson.count, 1)
  assert.ok(editJson.files[0].path.endsWith('hero-dark.png'))

  // 6. batch_generate_images
  const batchRes = await handler({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: {
      name: 'batch_generate_images',
      arguments: {
        prompts: ['variant A', 'variant B', 'variant C'],
        concurrency: 2,
        filename_prefix: 'ab',
      },
    },
  })
  const batchJson = JSON.parse(batchRes.result.content[0].text)
  assert.equal(batchJson.succeeded, 3)
  assert.equal(batchJson.failed, 0)

  await fs.rm(tmpDir, { recursive: true, force: true })
})

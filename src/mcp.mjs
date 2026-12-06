import { OpenAIImageClient, saveImageItems } from './client.mjs'

export const SERVER_INFO = {
  name: 'mcp-openai-image',
  version: '0.1.0',
}

export const TOOLS = [
  {
    name: 'generate_image',
    description:
      'Generate an image from a text prompt using any OpenAI-compatible /v1/images/generations gateway and save it locally.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Detailed visual description of the image to generate.',
        },
        model: {
          type: 'string',
          description:
            'Image model ID (defaults to OPENAI_IMAGE_MODEL env var, e.g. gpt-image-2.6-lite, gpt-image-2.6-flare-ent, gpt-image-1).',
        },
        size: {
          type: 'string',
          description: 'Output resolution, e.g. 1024x1024, 1536x1024, 1024x1536, 2048x2048.',
          default: '1024x1024',
        },
        n: {
          type: 'integer',
          minimum: 1,
          maximum: 8,
          default: 1,
          description: 'Number of images to request in a single API call.',
        },
        quality: {
          type: 'string',
          description: 'Optional quality parameter supported by upstream (e.g. standard, hd, low, medium, high).',
        },
        aspect_ratio: {
          type: 'string',
          description: 'Optional aspect ratio hint for gateways that support it (e.g. 16:9, 3:4, 1:1).',
        },
        output_dir: {
          type: 'string',
          description: 'Directory to write generated image files (defaults to current working directory).',
        },
        filename_prefix: {
          type: 'string',
          description: 'Filename prefix without extension (defaults to timestamped name).',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'edit_image',
    description:
      'Edit or restyle an existing local image via /v1/images/edits (image-to-image, background replacement, or masked inpainting).',
    inputSchema: {
      type: 'object',
      properties: {
        image_path: {
          type: 'string',
          description: 'Absolute or relative path to the source image (PNG/JPG/WebP).',
        },
        prompt: {
          type: 'string',
          description: 'Instructions describing how to transform or edit the source image.',
        },
        mask_path: {
          type: 'string',
          description: 'Optional path to a PNG mask image where transparent regions indicate editable areas.',
        },
        model: {
          type: 'string',
          description: 'Image editing model ID (defaults to OPENAI_IMAGE_MODEL).',
        },
        size: {
          type: 'string',
          description: 'Optional output size, e.g. 1024x1024.',
        },
        n: {
          type: 'integer',
          minimum: 1,
          maximum: 4,
          default: 1,
        },
        output_dir: {
          type: 'string',
          description: 'Directory to write edited image files.',
        },
        filename_prefix: {
          type: 'string',
          description: 'Filename prefix without extension.',
        },
      },
      required: ['image_path', 'prompt'],
    },
  },
  {
    name: 'batch_generate_images',
    description:
      'Generate multiple prompts or A/B visual variants concurrently (bounded concurrency) and save all outputs into one folder.',
    inputSchema: {
      type: 'object',
      properties: {
        prompts: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 20,
          description: 'List of prompts to generate in parallel.',
        },
        model: {
          type: 'string',
          description: 'Model ID used for every prompt in the batch.',
        },
        size: {
          type: 'string',
          default: '1024x1024',
        },
        concurrency: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          default: 4,
          description: 'Max simultaneous requests (default 4).',
        },
        output_dir: {
          type: 'string',
          description: 'Target directory for all batch images.',
        },
        filename_prefix: {
          type: 'string',
          default: 'batch',
        },
      },
      required: ['prompts'],
    },
  },
  {
    name: 'list_image_models',
    description:
      'Query GET /v1/models on the configured gateway and filter available image generation models.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
]

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length)
  let nextIndex = 0
  const poolSize = Math.min(Math.max(1, concurrency), items.length)

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex
      nextIndex += 1
      results[current] = await worker(items[current], current)
    }
  }

  await Promise.all(Array.from({ length: poolSize }, () => runWorker()))
  return results
}

export function createMcpHandler(options = {}) {
  const client =
    options.client ||
    new OpenAIImageClient({
      apiKey: process.env.OPENAI_API_KEY || process.env.SIXSIXCODE_API_KEY || '',
      baseUrl: process.env.OPENAI_BASE_URL || process.env.SIXSIXCODE_BASE_URL || 'https://api.openai.com/v1',
      defaultModel: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-lite',
    })
  const defaultOutputDir = options.defaultOutputDir || process.env.OPENAI_IMAGE_OUTPUT_DIR || process.cwd()

  async function callTool(name, args = {}) {
    if (name === 'generate_image') {
      if (!args.prompt || typeof args.prompt !== 'string') {
        throw new Error('Missing required string parameter: prompt')
      }
      const res = await client.generate(args)
      const saved = await saveImageItems(
        res.items,
        args.output_dir || defaultOutputDir,
        args.filename_prefix || `gen-${Date.now()}`,
        client.fetchImpl
      )
      return {
        model: args.model || client.defaultModel,
        base_url: client.baseUrl,
        count: saved.length,
        files: saved,
      }
    }

    if (name === 'edit_image') {
      if (!args.image_path || !args.prompt) {
        throw new Error('Missing required parameters: image_path and prompt')
      }
      const res = await client.edit(args)
      const saved = await saveImageItems(
        res.items,
        args.output_dir || defaultOutputDir,
        args.filename_prefix || `edit-${Date.now()}`,
        client.fetchImpl
      )
      return {
        model: args.model || client.defaultModel,
        base_url: client.baseUrl,
        count: saved.length,
        files: saved,
      }
    }

    if (name === 'batch_generate_images') {
      if (!Array.isArray(args.prompts) || args.prompts.length === 0) {
        throw new Error('Missing required non-empty array parameter: prompts')
      }
      const concurrency = Math.min(10, Math.max(1, Number(args.concurrency) || 4))
      const basePrefix = args.filename_prefix || `batch-${Date.now()}`
      const settled = await runWithConcurrency(args.prompts, concurrency, async (prompt, idx) => {
        try {
          const res = await client.generate({
            prompt,
            model: args.model,
            size: args.size || '1024x1024',
            n: 1,
          })
          const saved = await saveImageItems(
            res.items,
            args.output_dir || defaultOutputDir,
            `${basePrefix}-${String(idx + 1).padStart(2, '0')}`,
            client.fetchImpl
          )
          return { index: idx + 1, status: 'ok', prompt, files: saved }
        } catch (error) {
          return {
            index: idx + 1,
            status: 'error',
            prompt,
            error: error instanceof Error ? error.message : String(error),
          }
        }
      })
      return {
        model: args.model || client.defaultModel,
        base_url: client.baseUrl,
        total: args.prompts.length,
        succeeded: settled.filter((r) => r.status === 'ok').length,
        failed: settled.filter((r) => r.status === 'error').length,
        results: settled,
      }
    }

    if (name === 'list_image_models') {
      const res = await client.listImageModels()
      return {
        base_url: client.baseUrl,
        ...res,
      }
    }

    throw new Error(`Unknown tool: ${name}`)
  }

  return async function handleJsonRpc(message) {
    if (!message || typeof message !== 'object') {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC request' },
      }
    }

    const { id, method, params } = message

    // JSON-RPC notifications (no id) require no response
    if (method && id === undefined) {
      return null
    }

    if (method === 'initialize') {
      const protocolVersion =
        (params && typeof params.protocolVersion === 'string' && params.protocolVersion) ||
        '2024-11-05'
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: {},
          },
          serverInfo: SERVER_INFO,
        },
      }
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} }
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS },
      }
    }

    if (method === 'tools/call') {
      try {
        const toolName = params?.name
        const toolArgs = params?.arguments || {}
        const output = await callTool(toolName, toolArgs)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
            isError: false,
          },
        }
      } catch (error) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: error instanceof Error ? error.message : String(error),
              },
            ],
            isError: true,
          },
        }
      }
    }

    return {
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code: -32601, message: `Method not found: ${method}` },
    }
  }
}

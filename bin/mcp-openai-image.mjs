#!/usr/bin/env node
import readline from 'node:readline'
import { createMcpHandler } from '../src/mcp.mjs'

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stderr.write(
    [
      'mcp-openai-image — Zero-dependency MCP server for OpenAI-compatible image gateways',
      '',
      'Environment variables:',
      '  OPENAI_API_KEY          API key for your gateway (required)',
      '  OPENAI_BASE_URL         Gateway base URL (default: https://api.openai.com/v1)',
      '                          66code example: https://api.66code.cc/v1',
      '  OPENAI_IMAGE_MODEL      Default image model (default: gpt-image-2.6-lite)',
      '  OPENAI_IMAGE_OUTPUT_DIR Default folder to save generated images (default: cwd)',
      '',
      'Runs over MCP stdio JSON-RPC 2.0. Add it to Claude Code, Cursor, Cline, or Cherry Studio.',
    ].join('\n') + '\n'
  )
  process.exit(0)
}

const handleJsonRpc = createMcpHandler()
const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})

rl.on('line', async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  let parsed
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    const errPayload = {
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: `Parse error: ${error instanceof Error ? error.message : String(error)}`,
      },
    }
    process.stdout.write(`${JSON.stringify(errPayload)}\n`)
    return
  }

  try {
    const response = await handleJsonRpc(parsed)
    if (response !== null) {
      process.stdout.write(`${JSON.stringify(response)}\n`)
    }
  } catch (error) {
    process.stderr.write(
      `[mcp-openai-image] unhandled error: ${error instanceof Error ? error.stack || error.message : String(error)}\n`
    )
  }
})

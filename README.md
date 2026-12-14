# mcp-openai-image

> **Language / 语言**：**English** | [简体中文](./README.zh-CN.md)

[![mcp-openai-image MCP server](https://glama.ai/mcp/servers/@66code-cc/mcp-openai-image/badges/score.svg)](https://glama.ai/mcp/servers/@66code-cc/mcp-openai-image)

Browse tools, inspect the quality score (rated **A**), or test online with [MCP Inspector](https://glama.ai/mcp/inspector) on the [Glama MCP Server listing](https://glama.ai/mcp/servers/@66code-cc/mcp-openai-image).
Zero-dependency **Model Context Protocol (MCP)** server that gives **Claude Code, Cursor, Cline, Windsurf, and Cherry Studio** native image generation, image editing, and concurrent A/B batch generation through **any OpenAI-compatible `/v1/images/*` gateway**.

---

## Features

- **`generate_image`** — Text-to-image via `POST /v1/images/generations`, auto-detects PNG/JPEG/WebP, handles both `b64_json` and remote `url` responses, saves directly into your workspace.
- **`edit_image`** — Image-to-image / background swap / masked inpainting via `POST /v1/images/edits` (`multipart/form-data`).
- **`batch_generate_images`** — Generate up to 20 prompts or A/B visual variants concurrently (bounded concurrency) in one tool call.
- **`list_image_models`** — Query `GET /v1/models` and list image-capable model IDs available on your key.
- **Zero runtime dependencies** — Pure Node.js 20+ ESM (`fetch`, `FormData`, `Blob`), starts in <100 ms via `npx`.

---

## Quick Start

### 1. Claude Code

```bash
claude mcp add openai-image \
  -e OPENAI_API_KEY="sk-your-key" \
  -e OPENAI_BASE_URL="https://api.66code.cc/v1" \
  -e OPENAI_IMAGE_MODEL="gpt-image-2.6-lite" \
  -- npx -y mcp-openai-image
```

### 2. Cursor / Cline / Windsurf (`mcp.json`)

```json
{
  "mcpServers": {
    "openai-image": {
      "command": "npx",
      "args": ["-y", "mcp-openai-image"],
      "env": {
        "OPENAI_API_KEY": "sk-your-key",
        "OPENAI_BASE_URL": "https://api.66code.cc/v1",
        "OPENAI_IMAGE_MODEL": "gpt-image-2.6-lite"
      }
    }
  }
}
```

### 3. Any Other OpenAI-Compatible Endpoint

Swap `OPENAI_BASE_URL` and `OPENAI_IMAGE_MODEL` to whatever provider you prefer:

- Official OpenAI: `https://api.openai.com/v1` + `gpt-image-1`
- Self-hosted New API / Sub2API: `https://your-gateway.example.com/v1` + your model ID

---

## Tested OpenAI-Compatible Gateway Example: 66code

This server is maintained by [66code](https://66code.cc) and works with any standard OpenAI-compatible gateway.

Reference numbers verified on 66code's live public pricing endpoint (`GET https://api.66code.cc/api/v1/pricing/models`, as of 2026-12-12; live endpoint is always the source of truth):

- **Budget 1K tier (`-lite`)**: 7 exact SKUs (`gpt-image-2-lite`, `gpt-image-2.5-lite`, `gpt-image-2.5-flare-lite`, `gpt-image-2.5-sunburst-lite`, `gpt-image-2.6-lite`, `gpt-image-2.6-flare-lite`, `gpt-image-2.6-sunburst-lite`) at **¥0.005 / image** (1K only, ¥5 for 1,000 images) — useful for generating 4–10 layout/asset variants directly inside your IDE and picking the best one.
- **Enterprise tier (`-ent`) & Nano Banana**: `gpt-image-*-ent` at **¥0.20 / image**, `nano-banana-3` at **¥0.12 / image**, earlier `nano-banana*` SKUs at **¥0.10 / image** (check the live public pricing API for real-time rates across all 149 models).
- **Signup trial credit**: ¥0.80 account credit (equals ~160 images at the ¥0.005 1K `-lite` tier; higher tiers consume proportionally more).
- **Region notice**: Service availability follows upstream provider supported regions (mainland China is not on the supported region list).

Live public endpoints (no login required):
- Pricing: `https://api.66code.cc/api/v1/pricing/models`
- Channel status: `https://api.66code.cc/api/v1/model-plaza/channel-status`

---

## Related 66code-cc Open-Source Projects

- [`66code-cc/66code-examples`](https://github.com/66code-cc/66code-examples) — Minimal cURL, Python (streaming), Node.js & image generation examples plus Claude Code / Codex / Cursor configs
- [`66code-cc/ComfyUI-OpenAI-Image-Relay`](https://github.com/66code-cc/ComfyUI-OpenAI-Image-Relay) — Universal ComfyUI custom nodes for `/v1/images/generations` and masked `/v1/images/edits`
- [`66code-cc/llm-downgrade-check`](https://github.com/66code-cc/llm-downgrade-check) — Zero-dep CLI to verify OpenAI & Anthropic relay fidelity (8 deterministic BBH + shep items)

## Documentation, Live Pricing & Troubleshooting

- **Dedicated MCP Setup Guide**: [66code.cc/en/integrations/mcp-image-server.html](https://66code.cc/en/integrations/mcp-image-server.html?utm_source=github&utm_medium=readme&utm_campaign=mcp_openai_image) ([中文 MCP 接入指南](https://66code.cc/integrations/mcp-image-server.html))
- **Listed on Glama MCP Directory**: [glama.ai/mcp/servers/66code-cc/mcp-openai-image](https://glama.ai/mcp/servers/66code-cc/mcp-openai-image)
- **Commercial Image API Comparison**: [Seedream 5.5 vs Nano Banana 3 vs Grok Imagine 2.0 vs GPT-Image 2.6 Lite](https://66code.cc/en/seedream-5-5-vs-nano-banana-3-vs-gpt-image-2-6.html?utm_source=github&utm_medium=readme&utm_campaign=mcp_openai_image)
- **Unified Image Gateway Guide**: [66code.cc/en/unified-image-generation-api.html](https://66code.cc/en/unified-image-generation-api.html?utm_source=github&utm_medium=readme&utm_campaign=mcp_openai_image)
- **Troubleshooting**: [Fix Fake Checkerboard PNG Transparency, White Halo & 524 Timeouts](https://66code.cc/en/troubleshooting/gpt-image-transparent-background-fix.html?utm_source=github&utm_medium=readme&utm_campaign=mcp_openai_image)

## Development & Tests

```bash
npm test
```

## License

MIT

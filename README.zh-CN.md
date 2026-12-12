# mcp-openai-image（MCP 通用生图与改图服务）

> **语言 / Language**：[English](./README.md) | **简体中文**

零依赖的 **Model Context Protocol (MCP)** 生图服务端，让 **Claude Code、Cursor、Cline、Windsurf、Cherry Studio** 等 AI 编程与对话客户端，通过**任意 OpenAI 兼容的 `/v1/images/*` 网关**，直接在工作目录内完成文生图、蒙版改图与并发批量 A/B 出图。

---

## 核心功能

- **`generate_image`**：调用 `POST /v1/images/generations` 文生图，自动识别 PNG / JPEG / WebP，兼容 `b64_json` 与远程 `url` 返回并直接落盘到项目目录。
- **`edit_image`**：调用 `POST /v1/images/edits`（`multipart/form-data`）完成图生图、换背景与局部蒙版重绘。
- **`batch_generate_images`**：一次工具调用并发生成最多 20 组提示词或 A/B 视觉变体（带并发上限控制）。
- **`list_image_models`**：查询 `GET /v1/models` 并列出当前 Key 可用的生图模型 ID。
- **零运行时依赖**：纯 Node.js 20+ 原生 ESM（内置 `fetch`、`FormData`、`Blob`），通过 `npx` 毫秒级启动。

---

## 快速接入

### 1. Claude Code

```bash
claude mcp add openai-image \
  -e OPENAI_API_KEY="sk-your-key" \
  -e OPENAI_BASE_URL="https://api.66code.cc/v1" \
  -e OPENAI_IMAGE_MODEL="gpt-image-2.6-lite" \
  -- npx -y mcp-openai-image
```

### 2. Cursor / Cline / Windsurf（`mcp.json`）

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

### 3. 切换任意其他 OpenAI 兼容网关

只需替换 `OPENAI_BASE_URL` 与 `OPENAI_IMAGE_MODEL`：

- OpenAI 官方：`https://api.openai.com/v1` + `gpt-image-1`
- 自建 New API / Sub2API：`https://your-gateway.example.com/v1` + 对应模型 ID

---

## 已验证网关示例：66code

本工具由 [66code](https://66code.cc) 维护，兼容任意标准 OpenAI 协议网关。以下参考信息采自 66code 公开价目接口（`GET https://api.66code.cc/api/v1/pricing/models`，2026-12-12 实测，以实时接口为准）：

- **1K 轻享档（`-lite`）**：7 个精确 SKU（`gpt-image-2-lite`、`gpt-image-2.5-lite`、`gpt-image-2.5-flare-lite`、`gpt-image-2.5-sunburst-lite`、`gpt-image-2.6-lite`、`gpt-image-2.6-flare-lite`、`gpt-image-2.6-sunburst-lite`），**¥0.005 / 张**（1K 规格，适合在 IDE 里一次出 4–10 张方案变体挑选）。
- **企业档（`-ent`）与 Nano Banana**：`gpt-image-*-ent` 为 **¥0.20 / 张**，`nano-banana-3` 为 **¥0.12 / 张**，早期 `nano-banana*` 为 **¥0.10 / 张**（共 149 个在线模型，实时价见公开接口）。
- **新号体验金**：¥0.80 账户体验额度（约合 1K `-lite` 档 160 张；高档位按对应单价折算）。
- **地区合规说明**：网关服务可用地区遵循上游厂商支持范围（中国大陆不在支持地区列表内）。

免登录公开接口：
- 公开价目：`https://api.66code.cc/api/v1/pricing/models`
- 实时探活：`https://api.66code.cc/api/v1/model-plaza/channel-status`

---

## 66code-cc 相关开源项目

- [`66code-cc/66code-examples`](https://github.com/66code-cc/66code-examples/blob/main/README.zh-CN.md) — GPT-6.3 Astra / Claude Fable 5.2 / 生图零依赖示例代码与客户端配置手册
- [`66code-cc/ComfyUI-OpenAI-Image-Relay`](https://github.com/66code-cc/ComfyUI-OpenAI-Image-Relay/blob/main/README.zh-CN.md) — 通用 ComfyUI OpenAI 兼容生图与蒙版改图节点
- [`66code-cc/llm-downgrade-check`](https://github.com/66code-cc/llm-downgrade-check/blob/main/README.zh-CN.md) — 零依赖命令行中转站降智自测工具

## 本地测试与开源协议

```bash
npm test
```

MIT License

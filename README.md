<div align="center">

# 通用 TTS 工作台

**一个可自由切换 6 家 TTS 供应商的文字转语音 Web 工作台 —— 支持语音克隆、批量合成、长文自动分段。**

[![CI](https://img.shields.io/github/actions/workflow/status/2422725977/tts-workbench/ci.yml?style=flat-square&label=CI)](https://github.com/2422725977/tts-workbench/actions)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-000?style=flat-square&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Providers](https://img.shields.io/badge/providers-6-6ee7b7?style=flat-square)](#内置供应商)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square&logo=node.js)](#环境要求)

[快速开始](#快速开始) · [功能](#功能) · [内置供应商](#内置供应商) · [部署](#部署) · [常见问题](#常见问题)

</div>

---

把 Fish Audio、OpenAI、ElevenLabs、Azure、MiniMax 或任意自定义 HTTP 接口，统一成一套 API 和界面。你在控制台点一下就能换供应商，不用改一行代码。内置语音克隆和批量合成，长文自动按句分段、并发合成、ffmpeg 无损拼接。

![通用 TTS 工作台首页：文字输入框、语速/模型/情绪/输出格式选择与「生成语音」按钮](docs/screenshot.png)

> [!NOTE]
> 当前版本 **v1.0**（2026-12）· MIT 许可 · 支持 macOS / Linux / Windows（Docker）· Node ≥ 20。

三十秒跑起来：

```bash
git clone https://github.com/2422725977/tts-workbench && cd tts-workbench && ./start.sh
```

打开 http://localhost:3000 即可合成，控制台在 `/admin`。详细步骤见 [快速开始](#快速开始)。

## 功能

- **多供应商一键切换** —— 6 家内置（Fish Audio / OpenAI 兼容 / ElevenLabs / Azure / MiniMax / 自定义 HTTP），控制台切换即生效，各自独立配置密钥与默认音色。
- **语音克隆 + 即时试听** —— 上传 10~30 秒参考音频生成专属音色（Fish / ElevenLabs），克隆完直接合成一句验证效果。
- **批量合成** —— 每行一条文本（最多 50 条），后台逐条合成、实时进度，完成后打包 ZIP 下载（含 manifest）。
- **长文自动分段** —— 超长文本按句末标点切段、并发合成；有 ffmpeg 时 `-c copy` 无损合并，无 ffmpeg 自动回退字节拼接。
- **访问控制与限流** —— 未登录单次 1000 字（可调），每 IP 每分钟 10 次；API Key 只存服务端，前端拿不到。
- **控制台** —— 供应商管理、克隆、试听、用量统计、请求日志、运行时参数在线调整。

## 内置供应商

| 供应商 | 接口 | 音色列表 | 语音克隆 | 情绪标签 |
|---|---|:---:|:---:|:---:|
| Fish Audio | `POST /v1/tts` | ✅ | ✅ | ✅ |
| OpenAI（兼容） | `POST /audio/speech` | — | — | — |
| ElevenLabs | `POST /v1/text-to-speech/{id}` | ✅ | ✅ | — |
| Azure 语音 | SSML `/cognitiveservices/v1` | ✅ | — | — |
| MiniMax | `POST /v1/t2a_v2` | — | — | — |
| 自定义 HTTP | 任意 URL/方法/模板 | — | — | — |

新增供应商只需在 `lib/providers/` 加一个文件、在 `lib/providers/index.ts` 注册一行，控制台自动出现。

## 为什么用它

自己接 TTS，通常要为每家供应商各写一套签名、鉴权、错误处理、分段逻辑，换一家重写一遍。这个项目把这些收敛成一套：

- **一套接口对 6 家** —— 换供应商从「改代码 + 重新部署」变成「控制台点一下」，0 行改动。
- **长文一次到底** —— 500 字以上自动分段并发，ffmpeg `-c copy` 无损合并，10 分钟音频不用手动切。
- **批量 50 条一个 ZIP** —— 每行一条，后台跑完打包下载，省掉逐条点「生成」。
- **密钥不出服务端** —— 前端只调自己的 `/api/tts`，API Key 永远在服务端，浏览器抓包也拿不到。
- **零外部依赖打包** —— ZIP 打包、WAV 解析都是手写实现，`npm install` 只装 Next.js 本身。

## 快速开始

三种方式任选其一：

### 方式 A：一键脚本（推荐）

```bash
git clone https://github.com/2422725977/tts-workbench
cd tts-workbench
./start.sh
```

脚本会自动检查 Node、安装依赖、从模板生成 `.env.local`（含随机 `SESSION_SECRET`），然后启动。首次运行会提示你编辑 `.env.local` 填入 `ADMIN_PASSWORD`。

### 方式 B：手动

```bash
npm install
cp .env.example .env.local     # 填 ADMIN_PASSWORD、SESSION_SECRET，密钥可稍后在控制台填
npm run dev
```

### 方式 C：Docker

```bash
cp .env.example .env.local     # 填 ADMIN_PASSWORD、SESSION_SECRET
docker compose up --build
```

启动后访问：

| 页面 | 地址 | 用途 |
|---|---|---|
| 单条合成 | http://localhost:3000 | 输入文字 → 合成 → 播放/下载 |
| 批量合成 | http://localhost:3000/batch | 多行文本批量转语音、打包 ZIP |
| 控制台 | http://localhost:3000/admin | 供应商管理 / 克隆 / 统计 / 日志 |

**你应该看到**：前台一个深色输入框和「生成语音」按钮；控制台用 `ADMIN_PASSWORD` 登录后，在「供应商管理」里填密钥即可开始合成。

## 配置

所有密钥都可**只填在控制台**（内存级，重启恢复环境变量）。生产环境建议用环境变量固化。关键变量：

| 变量 | 说明 | 默认 |
|---|---|---|
| `TTS_PROVIDER` | 当前供应商 `fish\|openai\|elevenlabs\|azure\|minimax\|custom` | `fish` |
| `ADMIN_PASSWORD` | 控制台登录密码（**务必修改**） | — |
| `SESSION_SECRET` | 会话签名密钥（**务必改为长随机串**） | — |
| `GUEST_MAX_CHARS` / `USER_MAX_CHARS` | 未登录 / 登录单次字数上限 | `1000` / `5000` |
| `CHUNK_MAX` / `CONCURRENCY` | 长文分段大小 / 并发数 | `500` / `3` |
| `FISH_API_KEY` 等 | 各供应商密钥（也可在控制台填） | — |

完整列表见 [`.env.example`](./.env.example)。

## 环境要求

- **Node.js ≥ 20**（用到 `fetch`、`FormData` 等原生 API）
- **ffmpeg**（可选）：装了才能长文无损合并，没装自动回退字节拼接
- 部署到 Serverless（如 Vercel）时无 ffmpeg，长文合并质量略降，且内存统计不跨实例共享

## 工作原理

```
前台/接口 ──► /api/tts ──► providerStore(当前供应商+配置) ──► providers/<id>.synthesize()
                                                              │
控制台 ──► /api/admin/providers（切换/配置）  /api/admin/voices（音色）  /api/admin/clone（克隆）
```

- 每家供应商实现统一接口 `TtsProvider`：`synthesize(cfg, params)` + 可选 `listVoices` / `cloneVoice`。
- 供应商配置由 `lib/providerStore.ts` 统一管理，控制台在线编辑、密钥脱敏显示。
- 合成逻辑（分段/并发/合并）抽在 `lib/synth.ts`，单条与批量复用。

## 目录结构

```
tts-workbench/
├── app/
│   ├── page.tsx              # 单条合成
│   ├── batch/page.tsx        # 批量合成
│   ├── admin/page.tsx        # 控制台
│   └── api/                  # tts / batch / me / admin/*
├── lib/
│   ├── providers/            # 各供应商实现 + 注册表
│   ├── providerStore.ts      # 供应商配置（内存级）
│   ├── synth.ts              # 共享合成逻辑
│   ├── batchStore.ts         # 批量任务（内存级）
│   ├── zip.ts                # 无依赖 ZIP 打包
│   ├── audioMerge.ts         # ffmpeg 合并 / 字节拼接
│   └── session/auth/guard/usage/split/config.ts
├── start.sh · Dockerfile · docker-compose.yml
└── .env.example
```

## 安全与隐私

- 所有供应商 API Key 只存在服务端（环境变量或内存配置），**前端永远拿不到**。
- 会话用 HMAC-SHA256 签名的 HttpOnly Cookie，`SESSION_SECRET` 泄露等于会话可伪造，务必改。
- 用量统计、供应商配置、批量任务均为**进程内存级**，重启清零；生产持久化请接 Redis / 数据库。
- 克隆音频仅转发给对应供应商，不落盘。

## 部署

标准 Next.js 应用，可部署到 VPS / Docker / Vercel。把上表环境变量配到平台即可，**不要**提交 `.env.local`。

- **VPS / Docker**：`docker compose up --build`，前面挂 Nginx 反代 + HTTPS。
- **Vercel**：导入仓库 → Settings → Environment Variables 填变量 → 绑定域名（注意无 ffmpeg）。

## 常见问题

<details>
<summary>没有供应商密钥能跑吗？</summary>

能启动、能进控制台，但合成会提示「缺少必填配置」。在控制台「供应商管理」填任一供应商的密钥即可。
</details>

<details>
<summary>为什么长文合成有接缝 / Opus 只返回第一段？</summary>

MP3/WAV 有 ffmpeg 时无损合并；Opus/PCM 多段拼接兼容性差，只返回第一段。需要长文高质量请用 MP3/WAV + 装 ffmpeg。
</details>

<details>
<summary>克隆音色支持哪些供应商？</summary>

目前 Fish Audio 和 ElevenLabs。其余供应商不支持上传克隆，控制台不会显示克隆入口。
</details>

<details>
<summary>配置重启就没了？</summary>

对，控制台改的配置是内存级。要持久化就把值写进 `.env.local`（或接数据库）。
</details>

## 贡献

欢迎提 [Issue](https://github.com/2422725977/tts-workbench/issues) 和 PR。

- 新增供应商是最常见的贡献：加 `lib/providers/<id>.ts` + 在注册表加一行即可。
- 完整的开发流程、代码风格与 PR 规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。

如果这个项目帮你省了接入多家 TTS 的时间，点个 ⭐ Star 是最实在的支持。

## 许可

[MIT](LICENSE)

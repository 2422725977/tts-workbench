# 通用 TTS 工作台

一个可**自由切换多家 TTS 供应商**的文字转语音 Web 工作台。包含**用户前台**（输入文字 → 合成语音 → 播放/下载）和**内部控制台**（供应商管理、用量统计、音色管理、请求日志），未登录用户单次合成限制 1000 字。

内置供应商：**Fish Audio / OpenAI（兼容）/ ElevenLabs / Azure 语音 / MiniMax / 自定义 HTTP**，并可随时在控制台切换与配置。

## 架构

```
前台/接口  ──►  /api/tts  ──►  providerStore(当前供应商+配置)  ──►  providers/<id>.synthesize()
                                                                    │
控制台 ──► /api/admin/providers（切换/配置）  /api/admin/voices（音色）  /api/admin/preview（试听）
```

- 每家供应商在 `lib/providers/<id>.ts` 实现统一接口 `TtsProvider`：`synthesize(cfg, params)` 与可选 `listVoices(cfg)`。
- `lib/providers/index.ts` 是注册表；新增供应商只需加一个文件 + 注册一行。
- 供应商配置（密钥、baseUrl、默认音色）由 `lib/providerStore.ts` 统一管理，控制台在线编辑，密钥脱敏显示。

## 功能

- 🎙 **文字转语音**：输入文本，选择语速 / 模型 / 情绪 / 输出格式，一键合成试听、下载
- 🔀 **多供应商切换**：控制台一键切换当前供应商，各自独立配置密钥与默认音色
- ➕ **自定义 HTTP 供应商**：填 URL / 方法 / Header / Body 模板（`{{text}} {{voice}} {{speed}} {{format}} {{model}}` 占位），接入任意未内置的 TTS 接口
- 🎧 **控制台试听**：对任意已配置供应商直接合成一句试听，验证密钥/接口是否可用
- 🎤 **语音克隆**：上传参考音频（10~30 秒）生成专属音色（Fish Audio / ElevenLabs 支持），控制台一键上传，**克隆后可直接试听验证效果**（音色列表每项也可一键试听）
- 📦 **批量合成**：每行一条文本（最多 50 条），后台逐条合成、实时进度，完成后打包 ZIP 下载（含 manifest）
- 🔒 **访问控制**：未登录用户单次最多 **1000 字**（`GUEST_MAX_CHARS` 可调），登录/管理员额度更高
- 🛡 **密钥安全**：所有 API Key 只存在服务端，前端永远拿不到
- 🚦 **限流**：每个 IP / 用户每分钟最多 10 次合成
- 🧭 **内部控制台**（`/admin`，密码登录）：
  - 供应商管理（切换、编辑配置、试听、拉音色）
  - 用量概览（总请求、总字数、失败数、额度）
  - 最近请求日志（时间、身份、字数、音色、耗时、状态、IP）
  - 运行时配置（单段字数、并发段数、字数上限，内存级）
- 📜 **长文自动分段**：超长文本按语义边界切段并发合成后拼接；有 ffmpeg 时 `-c copy` 无损合并，否则回退字节拼接（MP3/WAV）

## 快速开始

```bash
npm install
cp .env.example .env.local
# 编辑 .env.local：填 TTS_PROVIDER、对应供应商密钥、ADMIN_PASSWORD、SESSION_SECRET
npm run dev
# 前台 http://localhost:3000   控制台 http://localhost:3000/admin
```

> 也可以只配 `ADMIN_PASSWORD` 与 `SESSION_SECRET`，登录控制台后在「供应商管理」里在线填密钥。

## 环境变量

| 变量 | 说明 | 默认 |
|---|---|---|
| `TTS_PROVIDER` | 当前启用的供应商 `fish\|openai\|elevenlabs\|azure\|minimax\|custom` | `fish` |
| `FISH_API_KEY` / `FISH_BASE_URL` / `FISH_DEFAULT_REFERENCE_ID` | Fish Audio 配置 | — |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | OpenAI 兼容接口 | — |
| `ELEVENLABS_API_KEY` / `ELEVENLABS_BASE_URL` | ElevenLabs | — |
| `AZURE_SPEECH_KEY` / `AZURE_SPEECH_ENDPOINT` | Azure 语音 | — |
| `MINIMAX_API_KEY` / `MINIMAX_BASE_URL` | MiniMax | — |
| `GUEST_MAX_CHARS` | 未登录单次字数上限 | `1000` |
| `USER_MAX_CHARS` | 登录用户单次字数上限 | `5000` |
| `CHUNK_MAX` | 长文分段单段最大字数 | `500` |
| `CONCURRENCY` | 分段合成并发数 | `3` |
| `FFMPEG_PATH` | ffmpeg 路径（可选） | PATH 中的 `ffmpeg` |
| `ADMIN_PASSWORD` | 控制台登录密码（**务必修改**） | — |
| `SESSION_SECRET` | 会话签名密钥（**务必改为长随机串**） | — |

## 目录结构

```
tts-workbench/
├── app/
│   ├── page.tsx                 # 用户前台（单条合成）
│   ├── batch/page.tsx           # 批量合成
│   ├── admin/page.tsx           # 内部控制台（供应商管理/克隆/统计/日志）
│   └── api/
│       ├── tts/route.ts         # 合成代理（字数校验 + 限流 + 调当前供应商 + 分段合并）
│       ├── batch/route.ts       # 批量任务创建/轮询
│       ├── batch/download/route.ts  # 批量打包 ZIP 下载
│       ├── me/route.ts          # 当前会话、额度、供应商能力
│       └── admin/
│           ├── login|logout/route.ts
│           ├── stats/route.ts       # 用量统计
│           ├── config/route.ts      # 运行时配置
│           ├── providers/route.ts   # 供应商列表/切换/配置/重置
│           ├── voices/route.ts      # 当前供应商音色
│           ├── clone/route.ts       # 语音克隆（上传参考音频）
│           ├── preview-voice/route.ts  # 指定音色试听（克隆后验证）
│           └── preview/route.ts     # 试听
├── lib/
│   ├── providers/               # 各供应商实现 + types + index 注册表
│   ├── providerStore.ts         # 供应商配置存储（内存级）
│   ├── synth.ts                 # 共享合成逻辑（分段/并发/合并）
│   ├── batchStore.ts            # 批量任务存储（内存级）
│   ├── zip.ts                   # 极简 ZIP 打包（无依赖）
│   ├── audioMerge.ts            # ffmpeg 无损合并 / 字节拼接
│   ├── session.ts / auth.ts / guard.ts / usage.ts / split.ts / config.ts
├── .env.example
└── README.md
```

## 新增一个供应商

1. 在 `lib/providers/` 新建 `myvendor.ts`，实现 `TtsProvider`（`meta` + `synthesize`，可选 `listVoices`）。
2. 在 `lib/providers/index.ts` 的 `REGISTRY` 里注册一行。
3. 控制台「供应商管理」即自动出现该供应商，可配置、切换、试听。

## 部署

标准 Next.js 应用，可部署到 Vercel / 自建 VPS / Docker。把环境变量配到平台即可，**不要**提交 `.env.local`。

> `lib/usage.ts` 与 `lib/providerStore.ts` 均为**进程内存级**，重启清零；Serverless 多实例不共享。生产持久化请接 Redis / 数据库。

## 说明

- 长文本请分段合成（各供应商单请求有长度上限，已内置自动分段）。
- 音频由对应供应商生成，使用时请遵守其服务条款。

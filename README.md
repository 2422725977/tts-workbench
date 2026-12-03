# Fish TTS 工作台

基于 [Fish Audio](https://fish.audio) 的文字转语音 Web 工作台。包含**用户前台**（输入文字 → 合成语音 → 播放/下载）和**内部控制台**（用量统计、音色管理、请求日志），未登录用户单次合成限制 1000 字。

## 功能

- 🎙 **文字转语音**：输入文本，选择语速 / 情绪 / 输出格式（MP3 / WAV / Opus），一键合成并试听、下载
- 🔒 **访问控制**：未登录用户单次最多 **1000 字**（`GUEST_MAX_CHARS` 可调），登录/管理员额度更高
- 🛡 **API Key 安全**：Fish Audio 的 API Key 只存在服务端环境变量，前端永远拿不到
- 🚦 **限流**：每个 IP / 用户每分钟最多 10 次合成，防刷
- 🧭 **内部控制台**（`/admin`，密码登录）：
  - 用量概览（总请求、总字数、失败数、额度、模型）
  - 拉取并查看 Fish 账号下的音色列表，复制 `reference_id`
  - 最近请求日志（时间、身份、字数、耗时、状态、IP）
  - **运行时配置**：在线调整单段最大字数、并发段数、未登录/登录字数上限（内存级，重启恢复默认）
- 🎭 **情绪控制**：s3-pro / drama-3 支持 `[happy]` 等方括号情绪标签
- 📜 **长文自动分段**：超长文本按语义边界（句末标点优先）自动切段，并发合成后拼接（MP3/WAV 支持）
  - 有 ffmpeg 时用 `ffmpeg -c copy` **无损合并**（无间隙）；无 ffmpeg（如 Serverless）自动回退字节拼接

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env.local
# 编辑 .env.local，填入 FISH_API_KEY、FISH_DEFAULT_REFERENCE_ID、ADMIN_PASSWORD 等

# 3. 本地运行
npm run dev
# 打开 http://localhost:3000 （前台）  http://localhost:3000/admin （控制台）
```

## 环境变量

| 变量 | 说明 | 默认 |
|---|---|---|
| `FISH_API_KEY` | Fish Audio API Key（**必填**，仅服务端） | — |
| `FISH_MODEL` | TTS 模型 | `s3-pro` |
| `FISH_DEFAULT_REFERENCE_ID` | 默认音色 model id | — |
| `GUEST_MAX_CHARS` | 未登录单次字数上限 | `1000` |
| `USER_MAX_CHARS` | 登录用户单次字数上限 | `5000` |
| `CHUNK_MAX` | 长文分段单段最大字数 | `500` |
| `CONCURRENCY` | 分段合成并发数 | `3` |
| `FFMPEG_PATH` | ffmpeg 可执行文件路径（可选） | PATH 中的 `ffmpeg` |
| `ADMIN_PASSWORD` | 控制台登录密码（**务必修改**） | `change-me-please` |
| `SESSION_SECRET` | 会话签名密钥（**务必修改为长随机串**） | — |

## 目录结构

```
fish-tts-workbench/
├── app/
│   ├── page.tsx              # 用户前台
│   ├── admin/page.tsx        # 内部控制台
│   ├── layout.tsx
│   ├── globals.css
│   └── api/
│       ├── tts/route.ts      # 合成代理（字数校验 + 限流 + 转发 Fish）
│       ├── me/route.ts       # 当前会话与额度
│       └── admin/
│           ├── login/route.ts
│           ├── logout/route.ts
│           ├── stats/route.ts    # 用量统计
│           └── voices/route.ts   # 音色列表
├── lib/
│   ├── session.ts            # 签名 Cookie 会话
│   ├── auth.ts               # 会话读取 + 额度计算
│   ├── guard.ts              # 限流 + 管理员鉴权
│   └── usage.ts              # 内存用量统计
├── .env.example
├── package.json
└── README.md
```

## 部署

本项目是标准 Next.js 应用，可部署到任意支持 Node 的平台（Vercel / 自建 VPS / Docker）。部署时把上表环境变量配置到平台即可，**不要**把 `.env.local` 提交到仓库。

- **Vercel**：导入仓库 → Settings → Environment Variables 填变量 → 绑定域名。
- **VPS**：`npm run build && npm start`，前面挂 Nginx 反代 + HTTPS。

> 注意：`lib/usage.ts` 的统计是**进程内存级**，重启清零。需要持久化请接入 Redis / 数据库。Serverless 平台（如 Vercel）多实例下统计不共享，仅作演示。

## 说明

- 长文本请分段合成（Fish 单请求有长度上限）。
- 音频由 Fish Audio 生成，使用时请遵守其服务条款。
- 开发/试玩可把 `FISH_MODEL` 设为 `s3-pro-free`（免费额度）。

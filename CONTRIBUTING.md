# 贡献指南

感谢你愿意改进通用 TTS 工作台。这份文档说明如何提 Issue、如何开发、如何新增一个供应商。

## 提 Issue

- **Bug**：说明复现步骤、期望结果、实际结果，附上浏览器控制台或服务端日志。
- **新供应商**：说明供应商名称、官方文档链接、接口形态（REST / 是否需要签名 / 返回格式）。
- **功能建议**：说明使用场景，而不是只写「希望支持 X」。

## 本地开发

```bash
git clone https://github.com/2422725977/tts-workbench
cd tts-workbench
npm install
cp .env.example .env.local     # 填 ADMIN_PASSWORD、SESSION_SECRET
npm run dev                    # http://localhost:3000
```

提交前请确保：

```bash
npm run build
```

构建通过再提 PR（build 会跑类型检查；CI 也只跑 build）。

## 新增一个供应商（最常见的贡献）

1. 在 `lib/providers/` 新建 `<id>.ts`，实现 `TtsProvider` 接口（参考 `lib/providers/types.ts`）：

   ```ts
   export const myProvider: TtsProvider = {
     meta: { id: "my", name: "My TTS", docsUrl: "...", description: "...",
             fields: [/* 配置项，secret 字段会脱敏显示 */],
             capabilities: { voices: false, emotion: false, formats: ["mp3"] } },
     async synthesize(cfg, params) {
       // 调你的接口，返回 { audio: Buffer, contentType: "audio/mpeg" }
     },
     // 可选：async listVoices(cfg) / async cloneVoice(cfg, params)
   };
   ```

2. 在 `lib/providers/index.ts` 的 `REGISTRY` 里注册一行，`providerIds` 自动包含。

3. 控制台「供应商管理」会自动出现新供应商，无需改前端。

4. 在 README 的「内置供应商」表格补一行。

## 代码风格

- TypeScript，尽量不加新依赖（打包、WAV 解析都是手写的）。
- 供应商相关逻辑放 `lib/providers/`，通用合成逻辑放 `lib/synth.ts`。
- 不提交 `.env.local`、`node_modules`、`.next`。

## 提交 PR

- 一个 PR 只做一件事，标题写清改了什么。
- 描述里说明动机和测试方式（本地跑了什么、结果如何）。
- CI 必须绿。

import { TtsProvider } from "./types";

// 自定义 HTTP：用户自己填 URL + 方法 + header + body 模板（JSON 里用 {{text}} {{voice}} {{speed}} {{format}} 占位）
// 适合接入任意未内置的供应商或自建服务。响应直接当作音频字节。
export const custom: TtsProvider = {
  meta: {
    id: "custom",
    name: "自定义 HTTP",
    docsUrl: "",
    description: "填 URL/方法/Header/Body 模板，接入任意 TTS 接口。占位符：{{text}} {{voice}} {{speed}} {{format}} {{model}}",
    fields: [
      { key: "url", label: "请求 URL", type: "url", required: true, placeholder: "https://your-tts.example.com/synthesize" },
      { key: "method", label: "方法", placeholder: "POST" },
      { key: "headers", label: "Headers（JSON）", placeholder: '{"Authorization":"Bearer xxx"}' },
      { key: "bodyTemplate", label: "Body 模板（JSON）", placeholder: '{"text":"{{text}}","voice":"{{voice}}","speed":{{speed}}}' },
      { key: "defaultVoice", label: "默认音色", placeholder: "" },
    ],
    capabilities: {
      voices: false,
      emotion: false,
      formats: ["mp3", "wav", "opus", "pcm", "flac", "aac"],
      models: [],
    },
  },
  async synthesize(cfg, p) {
    if (!cfg.url) throw new Error("自定义供应商需配置请求 URL");
    const vars: Record<string, string> = {
      text: p.text,
      voice: p.voice || "",
      speed: String(p.speed),
      format: p.format,
      model: p.model || "",
    };
    const fill = (s: string) =>
      s.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");

    let headers: Record<string, string> = { "Content-Type": "application/json" };
    if (cfg.headers) {
      try {
        headers = { ...headers, ...JSON.parse(cfg.headers) };
      } catch {
        throw new Error("自定义 Headers 不是合法 JSON");
      }
    }

    const method = (cfg.method || "POST").toUpperCase();
    const init: RequestInit = { method, headers };
    if (method !== "GET" && cfg.bodyTemplate) {
      init.body = fill(cfg.bodyTemplate);
    }

    const res = await fetch(fill(cfg.url), init);
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`自定义 TTS (${res.status}): ${t.slice(0, 300)}`);
    }
    return { audio: await res.arrayBuffer(), contentType: res.headers.get("content-type") || "" };
  },
};

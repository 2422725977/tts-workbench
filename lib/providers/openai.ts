import { TtsProvider } from "./types";

// OpenAI 兼容 TTS：OpenAI / Azure OpenAI / 各类 OpenAI 兼容中转
// POST {base}/audio/speech  body { model, input, voice, speed, response_format }
export const openai: TtsProvider = {
  meta: {
    id: "openai",
    name: "OpenAI（兼容）",
    docsUrl: "https://platform.openai.com/docs/guides/text-to-speech",
    description: "OpenAI TTS 及所有 OpenAI 兼容接口（含中转站）。",
    fields: [
      { key: "apiKey", label: "API Key", secret: true, required: true },
      { key: "baseUrl", label: "Base URL", type: "url", placeholder: "https://api.openai.com/v1" },
      { key: "defaultVoice", label: "默认音色", placeholder: "alloy / echo / nova …" },
    ],
    capabilities: {
      voices: false,
      emotion: false,
      formats: ["mp3", "opus", "aac", "flac", "wav", "pcm"],
      models: ["tts-1", "tts-1-hd", "gpt-4o-mini-tts"],
    },
  },
  async synthesize(cfg, p) {
    const base = (cfg.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
    const res = await fetch(`${base}/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: p.model || "tts-1",
        input: p.text,
        voice: p.voice || "alloy",
        speed: p.speed,
        response_format: p.format === "opus" ? "opus" : p.format,
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OpenAI TTS (${res.status}): ${t.slice(0, 300)}`);
    }
    return { audio: await res.arrayBuffer(), contentType: "" };
  },
};

import { TtsProvider } from "./types";

// MiniMax 语音：POST {base}/v1/t2a_v2
// header Authorization: Bearer，body { model, text, voice_setting:{voice_id,speed,vol,pitch}, audio_setting:{format,sample_rate,bitrate} }
// 返回 JSON，audio 字段为 hex 编码的音频
export const minimax: TtsProvider = {
  meta: {
    id: "minimax",
    name: "MiniMax 语音",
    docsUrl: "https://platform.minimaxi.com/document/T2A%20V2",
    description: "MiniMax 海螺语音，中文表现好。",
    fields: [
      { key: "apiKey", label: "API Key", secret: true, required: true },
      { key: "baseUrl", label: "Base URL", type: "url", placeholder: "https://api.minimaxi.com" },
      { key: "defaultVoice", label: "默认 voice_id", placeholder: "female-shaonv" },
    ],
    capabilities: {
      voices: false,
      emotion: false,
      formats: ["mp3", "wav", "flac"],
      models: ["speech-02-hd", "speech-02-turbo", "speech-01-hd"],
    },
  },
  async synthesize(cfg, p) {
    const base = (cfg.baseUrl || "https://api.minimaxi.com").replace(/\/$/, "");
    const res = await fetch(`${base}/v1/t2a_v2`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: p.model || "speech-02-hd",
        text: p.text,
        stream: false,
        voice_setting: {
          voice_id: p.voice || "female-shaonv",
          speed: p.speed,
          vol: 1,
          pitch: 0,
        },
        audio_setting: {
          format: p.format === "wav" ? "wav" : p.format === "flac" ? "flac" : "mp3",
          sample_rate: 32000,
          bitrate: 128000,
        },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`MiniMax (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    const hex = data?.data?.audio;
    if (!hex) {
      throw new Error(`MiniMax 返回无音频: ${JSON.stringify(data).slice(0, 200)}`);
    }
    const buf = Buffer.from(hex, "hex");
    return { audio: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), contentType: "" };
  },
};

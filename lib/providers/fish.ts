import { TtsProvider } from "./types";

// Fish Audio：s3-pro / s2-pro 等，支持 [情绪] 标签
export const fish: TtsProvider = {
  meta: {
    id: "fish",
    name: "Fish Audio",
    docsUrl: "https://docs.fish.audio",
    description: "高质量中文/多语种，支持情绪标签与音色克隆。",
    fields: [
      { key: "apiKey", label: "API Key", secret: true, required: true, placeholder: "Fish 控制台获取" },
      { key: "baseUrl", label: "Base URL", type: "url", placeholder: "https://api.fish.audio" },
      { key: "defaultVoice", label: "默认音色 reference_id", placeholder: "模型 id" },
    ],
    capabilities: {
      voices: true,
      emotion: true,
      formats: ["mp3", "wav", "opus", "pcm"],
      models: ["s3-pro", "s2-pro", "s1"],
      clone: true,
    },
  },
  async synthesize(cfg, p) {
    const base = (cfg.baseUrl || "https://api.fish.audio").replace(/\/$/, "");
    const finalText = p.emotion ? `[${p.emotion}] ${p.text}` : p.text;
    const body: Record<string, any> = {
      text: finalText,
      reference_id: p.voice,
      format: p.format,
      prosody: { speed: p.speed, volume: 0, normalize_loudness: true },
    };
    if (p.format === "mp3") {
      body.mp3_bitrate = 128;
      body.sample_rate = 44100;
    }
    const res = await fetch(`${base}/v1/tts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
        model: p.model || "s3-pro",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Fish Audio (${res.status}): ${t.slice(0, 300)}`);
    }
    return { audio: await res.arrayBuffer(), contentType: "" };
  },
  async listVoices(cfg) {
    const base = (cfg.baseUrl || "https://api.fish.audio").replace(/\/$/, "");
    const res = await fetch(`${base}/model?page_size=50&page_number=1`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Fish Audio 音色 (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return (data.items || []).map((m: any) => ({
      id: m._id || m.id,
      title: m.title || m.name || "(未命名)",
      languages: m.languages || [],
      visibility: m.visibility || "",
      raw: m,
    }));
  },
  async cloneVoice(cfg, p) {
    const base = (cfg.baseUrl || "https://api.fish.audio").replace(/\/$/, "");
    const form = new FormData();
    form.append("type", "tts");
    form.append("title", p.title);
    if (p.description) form.append("description", p.description);
    if (p.texts && p.texts.length) form.append("texts", JSON.stringify(p.texts));
    form.append("voices", new Blob([p.audio], { type: p.mimeType || "audio/wav" }), p.filename || "ref.wav");
    const res = await fetch(`${base}/model`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      body: form,
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Fish Audio 克隆 (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return { id: data._id || data.id, title: data.title || p.title, raw: data };
  },
};

import { TtsProvider } from "./types";

// ElevenLabs：POST {base}/v1/text-to-speech/{voice_id}
// header xi-api-key，body { text, model_id, voice_settings:{stability,similarity_boost,style,use_speaker_boost} }
export const elevenlabs: TtsProvider = {
  meta: {
    id: "elevenlabs",
    name: "ElevenLabs",
    docsUrl: "https://elevenlabs.io/docs/api-reference/text-to-speech",
    description: "多语种高自然度，音色丰富，支持情感。",
    fields: [
      { key: "apiKey", label: "API Key", secret: true, required: true },
      { key: "baseUrl", label: "Base URL", type: "url", placeholder: "https://api.elevenlabs.io" },
      { key: "defaultVoice", label: "默认 voice_id", placeholder: "21m00Tcm4TlvDq8ikWAM" },
    ],
    capabilities: {
      voices: true,
      emotion: false,
      formats: ["mp3", "pcm"],
      models: ["eleven_multilingual_v2", "eleven_turbo_v2_5", "eleven_flash_v2_5"],
      clone: true,
    },
  },
  async synthesize(cfg, p) {
    const base = (cfg.baseUrl || "https://api.elevenlabs.io").replace(/\/$/, "");
    const voice = p.voice || "21m00Tcm4TlvDq8ikWAM";
    const fmt = p.format === "pcm" ? "pcm_16000" : "mp3_44100_128";
    const res = await fetch(`${base}/v1/text-to-speech/${voice}?output_format=${fmt}`, {
      method: "POST",
      headers: { "xi-api-key": cfg.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: p.text,
        model_id: p.model || "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ElevenLabs (${res.status}): ${t.slice(0, 300)}`);
    }
    return { audio: await res.arrayBuffer(), contentType: "" };
  },
  async listVoices(cfg) {
    const base = (cfg.baseUrl || "https://api.elevenlabs.io").replace(/\/$/, "");
    const res = await fetch(`${base}/v1/voices`, { headers: { "xi-api-key": cfg.apiKey } });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ElevenLabs 音色 (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return (data.voices || []).map((v: any) => ({
      id: v.voice_id,
      title: v.name || "(未命名)",
      languages: v.labels ? Object.values(v.labels) : [],
      visibility: v.category || "",
      raw: v,
    }));
  },
  async cloneVoice(cfg, p) {
    const base = (cfg.baseUrl || "https://api.elevenlabs.io").replace(/\/$/, "");
    const form = new FormData();
    form.append("name", p.title);
    if (p.description) form.append("description", p.description);
    form.append("files", new Blob([p.audio], { type: p.mimeType || "audio/wav" }), p.filename || "ref.wav");
    const res = await fetch(`${base}/v1/voices/add`, {
      method: "POST",
      headers: { "xi-api-key": cfg.apiKey },
      body: form,
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ElevenLabs 克隆 (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return { id: data.voice_id, title: p.title, raw: data };
  },
};

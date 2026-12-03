import { TtsProvider } from "./types";

// Azure 语音服务：POST {base}/cognitiveservices/v1
// header Ocp-Apim-Subscription-Key + Content-Type application/ssml+xml
// base 形如 https://{region}.tts.speech.microsoft.com
export const azure: TtsProvider = {
  meta: {
    id: "azure",
    name: "Azure 语音",
    docsUrl: "https://learn.microsoft.com/azure/ai-services/speech-service/rest-text-to-speech",
    description: "微软 Azure 语音服务，音色多、稳定。",
    fields: [
      { key: "apiKey", label: "订阅 Key", secret: true, required: true },
      {
        key: "baseUrl",
        label: "Endpoint",
        type: "url",
        required: true,
        placeholder: "https://eastasia.tts.speech.microsoft.com",
      },
      { key: "defaultVoice", label: "默认音色", placeholder: "zh-CN-XiaoxiaoNeural" },
    ],
    capabilities: {
      voices: true,
      emotion: false,
      formats: ["mp3", "wav"],
      models: [],
    },
  },
  async synthesize(cfg, p) {
    const base = (cfg.baseUrl || "").replace(/\/$/, "");
    if (!base) throw new Error("Azure 需要配置 Endpoint");
    const voice = p.voice || "zh-CN-XiaoxiaoNeural";
    const fmt = p.format === "wav" ? "riff-24khz-16bit-mono-pcm" : "audio-24khz-48kbitrate-mono-mp3";
    const rate = Math.round((p.speed - 1) * 100);
    const rateStr = `${rate >= 0 ? "+" : ""}${rate}%`;
    const ssml = `<speak version='1.0' xml:lang='zh-CN'><voice name='${voice}'><prosody rate='${rateStr}'>${escapeXml(
      p.text
    )}</prosody></voice></speak>`;
    const res = await fetch(`${base}/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": cfg.apiKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": fmt,
        "User-Agent": "tts-workbench",
      },
      body: ssml,
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Azure (${res.status}): ${t.slice(0, 300)}`);
    }
    return { audio: await res.arrayBuffer(), contentType: "" };
  },
  async listVoices(cfg) {
    const base = (cfg.baseUrl || "").replace(/\/$/, "");
    if (!base) throw new Error("Azure 需要配置 Endpoint");
    const res = await fetch(`${base}/cognitiveservices/voices/list`, {
      headers: { "Ocp-Apim-Subscription-Key": cfg.apiKey },
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Azure 音色 (${res.status}): ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return (data || []).map((v: any) => ({
      id: v.ShortName,
      title: v.LocalName || v.ShortName,
      languages: v.Locale ? [v.Locale] : [],
      visibility: v.Status || "",
      raw: v,
    }));
  },
};

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

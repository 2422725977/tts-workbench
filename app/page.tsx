"use client";

import { useEffect, useRef, useState } from "react";

type Capabilities = {
  voices: boolean;
  emotion: boolean;
  formats: string[];
  models?: string[];
};

type Me = {
  role: "guest" | "user" | "admin";
  name: string | null;
  maxChars: number;
  provider: string;
  providerName: string;
  capabilities: Capabilities | null;
  models: string[];
  defaultVoice: string;
};

const EMOTIONS = [
  { v: "", label: "默认（不加情绪）" },
  { v: "happy", label: "开心" },
  { v: "sad", label: "悲伤" },
  { v: "angry", label: "愤怒" },
  { v: "excited", label: "兴奋" },
  { v: "calm", label: "平静" },
  { v: "whisper", label: "低语" },
  { v: "serious", label: "严肃" },
];

export default function HomePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState(1.0);
  const [emotion, setEmotion] = useState("");
  const [format, setFormat] = useState("mp3");
  const [model, setModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [fileName, setFileName] = useState("tts.mp3");
  const [chunkInfo, setChunkInfo] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((m: Me) => {
        setMe(m);
        if (m.models?.length) setModel(m.models[0]);
        if (m.capabilities?.formats?.length && !m.capabilities.formats.includes("mp3")) {
          setFormat(m.capabilities.formats[0]);
        }
      })
      .catch(() => setMe(null));
  }, []);

  const charCount = [...text].length;
  const limit = me?.maxChars ?? 1000;
  const unlimited = limit === -1;
  const over = !unlimited && charCount > limit;
  const formats = me?.capabilities?.formats || ["mp3", "wav", "opus"];
  const supportsEmotion = me?.capabilities?.emotion ?? false;

  async function generate() {
    setError("");
    if (!text.trim()) {
      setError("请先输入文字");
      return;
    }
    if (over) {
      setError(`超出字数限制：当前 ${charCount} 字，最多 ${limit} 字`);
      return;
    }
    setLoading(true);
    setAudioUrl("");
    setChunkInfo("");
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed, emotion, format, model }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `请求失败 (${res.status})`);
      }
      const chunks = res.headers.get("X-Chunks");
      const mergedBy = res.headers.get("X-Merged-By");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      setFileName(`tts-${Date.now()}.${format}`);
      if (chunks && Number(chunks) > 1) {
        const how = mergedBy === "ffmpeg" ? "ffmpeg 无损合并" : "字节拼接";
        setChunkInfo(`已自动分段合成（共 ${chunks} 段，${how}）`);
      } else {
        setChunkInfo("");
      }
      setTimeout(() => audioRef.current?.play().catch(() => {}), 100);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <div className="header">
        <div className="brand">
          <span className="dot" />
          TTS 工作台
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className={`badge ${me?.role === "guest" ? "guest" : "admin"}`}>
            {me?.role === "guest"
              ? "未登录"
              : me?.role === "admin"
              ? "管理员"
              : me?.name || "已登录"}
          </span>
          <a href="/batch" className="btn ghost small">
            批量
          </a>
          <a href="/admin" className="btn ghost small">
            控制台
          </a>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <label style={{ margin: 0 }}>输入文字</label>
          <span className="badge" style={{ color: "var(--accent-2)" }}>
            供应商：{me?.providerName || "…"}
          </span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="在这里输入要转换成语音的文字…"
        />
        <div className={`counter ${over ? "over" : ""}`}>
          {charCount} / {unlimited ? "∞" : limit} 字
          {me?.role === "guest" && "（未登录上限 " + limit + " 字）"}
        </div>

        <div className="row" style={{ marginTop: 16 }}>
          <div className="field">
            <label>语速：{speed.toFixed(1)}x</label>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>
          {me?.models && me.models.length > 0 && (
            <div className="field">
              <label>模型</label>
              <select value={model} onChange={(e) => setModel(e.target.value)}>
                {me.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}
          {supportsEmotion && (
            <div className="field">
              <label>情绪</label>
              <select value={emotion} onChange={(e) => setEmotion(e.target.value)}>
                {EMOTIONS.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label>输出格式</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              {formats.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: 18, display: "flex", gap: 12, alignItems: "center" }}>
          <button className="btn" onClick={generate} disabled={loading || over}>
            {loading ? "合成中…" : "生成语音"}
          </button>
          {audioUrl && (
            <a className="btn ghost" href={audioUrl} download={fileName}>
              下载音频
            </a>
          )}
        </div>

        {error && <div className="error">{error}</div>}
        {chunkInfo && (
          <div className="notice" style={{ marginTop: 10, color: "var(--accent-2)" }}>
            {chunkInfo}
          </div>
        )}

        {audioUrl && <audio ref={audioRef} src={audioUrl} controls style={{ marginTop: 16 }} />}
      </div>

      <div className="card">
        <p className="notice">
          · 未登录用户单次最多 <b>{me?.maxChars === -1 ? "不限" : me?.maxChars ?? 1000}</b> 字；
          登录/授权后可提升额度。
          <br />· 长文本会自动按句分段合成并拼接（MP3/WAV 支持无损合并）。
          <br />· 当前供应商：<b>{me?.providerName || "…"}</b>，可在控制台切换。
        </p>
      </div>

      <div className="footer">通用 TTS 工作台 · 支持多供应商切换</div>
    </main>
  );
}

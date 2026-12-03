"use client";

import { useEffect, useRef, useState } from "react";

type Me = {
  role: string;
  maxChars: number;
  providerName: string;
  models: string[];
  capabilities: { formats: string[]; models?: string[] } | null;
};

type JobItem = {
  index: number;
  status: string;
  error?: string;
  bytes?: number;
  filename?: string;
  preview: string;
};

type Job = {
  id: string;
  status: string;
  total: number;
  done: number;
  failed: number;
  error?: string;
  items: JobItem[];
};

export default function BatchPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState(1.0);
  const [format, setFormat] = useState("mp3");
  const [model, setModel] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const timer = useRef<any>(null);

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
      .catch(() => {});
    return () => clearInterval(timer.current);
  }, []);

  const lines = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const formats = me?.capabilities?.formats || ["mp3", "wav"];

  async function start() {
    setError("");
    if (lines.length === 0) {
      setError("请每行输入一条文本");
      return;
    }
    setCreating(true);
    setJob(null);
    try {
      const r = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed, format, model }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `请求失败 (${r.status})`);
      poll(d.id);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setCreating(false);
    }
  }

  function poll(id: string) {
    clearInterval(timer.current);
    const tick = async () => {
      try {
        const r = await fetch(`/api/batch?id=${id}`);
        if (!r.ok) return;
        const d: Job = await r.json();
        setJob(d);
        if (d.status === "done" || d.status === "error") {
          clearInterval(timer.current);
        }
      } catch {}
    };
    tick();
    timer.current = setInterval(tick, 1200);
  }

  const finished = job && (job.status === "done" || job.status === "error");

  return (
    <main className="container">
      <div className="header">
        <div className="brand">
          <span className="dot" />
          批量合成
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/" className="btn ghost small">
            单条合成
          </a>
          <a href="/admin" className="btn ghost small">
            控制台
          </a>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
          <label style={{ margin: 0 }}>每行一条文本（最多 50 条）</label>
          <span className="badge" style={{ color: "var(--accent-2)" }}>
            供应商：{me?.providerName || "…"}
          </span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"第一条文本…\n第二条文本…\n第三条文本…"}
          style={{ minHeight: 180 }}
        />
        <div className="counter">
          共 {lines.length} 条{me?.maxChars && me.maxChars !== -1 ? ` · 单条上限 ${me.maxChars} 字` : ""}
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
          <button className="btn" onClick={start} disabled={creating || lines.length === 0}>
            {creating ? "提交中…" : `开始批量合成（${lines.length} 条）`}
          </button>
          {finished && job && job.done > 0 && (
            <a className="btn ghost" href={`/api/batch/download?id=${job.id}`}>
              下载 ZIP（{job.done} 个音频）
            </a>
          )}
        </div>

        {error && <div className="error">{error}</div>}
      </div>

      {job && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
            <b>
              进度：{job.done + job.failed} / {job.total}
              {job.failed > 0 && <span style={{ color: "var(--danger)" }}>（失败 {job.failed}）</span>}
            </b>
            <span className="badge">{job.status === "done" ? "已完成" : job.status === "error" ? "有错误" : "处理中…"}</span>
          </div>
          <div style={{ height: 8, background: "var(--panel-2)", borderRadius: 4, overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${job.total ? ((job.done + job.failed) / job.total) * 100 : 0}%`,
                background: "var(--accent-2)",
                transition: "width 0.3s",
              }}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            {job.items.map((it) => (
              <div
                key={it.index}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "6px 0",
                  borderBottom: "1px solid var(--border)",
                  fontSize: 13,
                }}
              >
                <span style={{ color: "var(--muted)", marginRight: 10 }}>#{it.index + 1}</span>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {it.preview}
                </span>
                <span
                  style={{
                    marginLeft: 10,
                    color:
                      it.status === "done"
                        ? "var(--accent-2)"
                        : it.status === "error"
                        ? "var(--danger)"
                        : "var(--muted)",
                  }}
                >
                  {it.status === "done"
                    ? `${it.bytes ? (it.bytes / 1024).toFixed(0) + "KB" : "✓"}`
                    : it.status === "error"
                    ? "失败"
                    : it.status === "running"
                    ? "合成中"
                    : "等待"}
                </span>
              </div>
            ))}
          </div>
          {job.error && <div className="error">{job.error}</div>}
        </div>
      )}

      <div className="footer">批量合成 · 逐条合成后打包 ZIP 下载</div>
    </main>
  );
}

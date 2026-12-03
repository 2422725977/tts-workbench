"use client";

import { useEffect, useRef, useState } from "react";

type ProviderField = {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  secret?: boolean;
  type?: string;
};

type ProviderMeta = {
  id: string;
  name: string;
  docsUrl: string;
  description: string;
  fields: ProviderField[];
  capabilities: { voices: boolean; emotion: boolean; formats: string[]; models?: string[]; clone?: boolean };
};

type Stats = {
  totalRequests: number;
  totalChars: number;
  failedRequests: number;
  guestMaxChars: number;
  userMaxChars: number;
  recent: Array<{
    ts: number;
    role: string;
    name?: string;
    chars: number;
    voice: string;
    ok: boolean;
    ip: string;
    ms: number;
  }>;
};

type RuntimeConfig = {
  chunkMax: number;
  concurrency: number;
  guestMaxChars: number;
  userMaxChars: number;
};

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [stats, setStats] = useState<Stats | null>(null);
  const [config, setConfig] = useState<RuntimeConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState("");

  const [providers, setProviders] = useState<ProviderMeta[]>([]);
  const [activeProvider, setActiveProvider] = useState("");
  const [configs, setConfigs] = useState<Record<string, Record<string, string>>>({});
  const [editing, setEditing] = useState<Record<string, Record<string, string>>>({});
  const [provMsg, setProvMsg] = useState("");
  const [savingProv, setSavingProv] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewing, setPreviewing] = useState(false);

  const [voices, setVoices] = useState<any[]>([]);
  const [voicesError, setVoicesError] = useState("");
  const [loadingVoices, setLoadingVoices] = useState(false);

  // 克隆
  const [cloneProvider, setCloneProvider] = useState("");
  const [cloneTitle, setCloneTitle] = useState("");
  const [cloneDesc, setCloneDesc] = useState("");
  const [cloneFile, setCloneFile] = useState<File | null>(null);
  const [cloning, setCloning] = useState(false);
  const [cloneMsg, setCloneMsg] = useState("");
  const [cloneResult, setCloneResult] = useState<{ id: string; title: string } | null>(null);
  const [auditionText, setAuditionText] = useState("你好，这是用这个音色合成的一段试听，效果如何？");
  const [auditionUrl, setAuditionUrl] = useState("");
  const [auditioning, setAuditioning] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    const r = await fetch("/api/admin/stats");
    if (r.ok) {
      setAuthed(true);
      loadData();
    } else {
      setAuthed(false);
    }
  }

  async function login() {
    setLoginError("");
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      setLoginError(d.error || "登录失败");
      return;
    }
    setAuthed(true);
    setPassword("");
    loadData();
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setStats(null);
  }

  async function loadData() {
    try {
      const r = await fetch("/api/admin/stats");
      if (r.ok) setStats(await r.json());
    } catch {}
    try {
      const r = await fetch("/api/admin/config");
      if (r.ok) setConfig(await r.json());
    } catch {}
    await loadProviders();
  }

  async function loadProviders() {
    try {
      const r = await fetch("/api/admin/providers");
      if (!r.ok) return;
      const d = await r.json();
      setProviders(d.providers || []);
      setActiveProvider(d.active || "");
      setConfigs(d.configs || {});
      // 初始化编辑态（secret 字段留空表示不修改）
      const init: Record<string, Record<string, string>> = {};
      for (const p of d.providers || []) {
        init[p.id] = {};
        for (const f of p.fields) init[p.id][f.key] = "";
      }
      setEditing(init);
    } catch {}
  }

  async function saveConfig() {
    if (!config) return;
    setSavingConfig(true);
    setConfigMsg("");
    try {
      const r = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "保存失败");
      setConfig(d.config);
      setConfigMsg("已保存 ✓（内存级，重启恢复默认）");
      loadData();
    } catch (e: any) {
      setConfigMsg("错误：" + (e?.message || String(e)));
    } finally {
      setSavingConfig(false);
    }
  }

  async function resetConfig() {
    setSavingConfig(true);
    setConfigMsg("");
    try {
      const r = await fetch("/api/admin/config", { method: "POST" });
      const d = await r.json();
      if (r.ok) {
        setConfig(d.config);
        setConfigMsg("已重置为默认值");
        loadData();
      }
    } finally {
      setSavingConfig(false);
    }
  }

  async function switchActive(id: string) {
    setProvMsg("");
    const r = await fetch("/api/admin/providers", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: id }),
    });
    const d = await r.json();
    if (!r.ok) {
      setProvMsg("错误：" + (d.error || "切换失败"));
      return;
    }
    setActiveProvider(d.active);
    setProvMsg(`已切换到「${providers.find((p) => p.id === d.active)?.name || d.active}」`);
  }

  async function saveProvider(id: string) {
    setSavingProv(true);
    setProvMsg("");
    try {
      const patch: Record<string, string> = {};
      const e = editing[id] || {};
      const meta = providers.find((p) => p.id === id);
      for (const f of meta?.fields || []) {
        const v = e[f.key];
        if (v !== undefined && v !== "") patch[f.key] = v;
      }
      if (Object.keys(patch).length === 0) {
        setProvMsg("没有要保存的改动（密钥留空表示不修改）");
        setSavingProv(false);
        return;
      }
      const r = await fetch("/api/admin/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { providerId: id, patch } }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "保存失败");
      setConfigs(d.configs || {});
      setEditing((prev) => ({ ...prev, [id]: {} }));
      setProvMsg(`「${meta?.name}」配置已保存 ✓`);
    } catch (e: any) {
      setProvMsg("错误：" + (e?.message || String(e)));
    } finally {
      setSavingProv(false);
    }
  }

  async function preview(id: string) {
    setPreviewing(true);
    setProvMsg("");
    setPreviewUrl("");
    try {
      const r = await fetch("/api/admin/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: id, text: "你好，这是一段语音试听。" }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || d.detail || `试听失败 (${r.status})`);
      }
      const blob = await r.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e: any) {
      setProvMsg("试听错误：" + (e?.message || String(e)));
    } finally {
      setPreviewing(false);
    }
  }

  async function loadVoices(id: string) {
    setLoadingVoices(true);
    setVoicesError("");
    setVoices([]);
    try {
      const r = await fetch(`/api/admin/voices?provider=${id}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || d.detail || "加载失败");
      setVoices(d.items || []);
    } catch (e: any) {
      setVoicesError(e?.message || String(e));
    } finally {
      setLoadingVoices(false);
    }
  }

  async function doClone() {
    const pid = cloneProvider || activeProvider;
    if (!cloneFile) {
      setCloneMsg("请选择参考音频文件");
      return;
    }
    setCloning(true);
    setCloneMsg("");
    setCloneResult(null);
    try {
      const fd = new FormData();
      fd.append("provider", pid);
      fd.append("title", cloneTitle || `克隆音色-${Date.now()}`);
      if (cloneDesc) fd.append("description", cloneDesc);
      fd.append("audio", cloneFile);
      const r = await fetch("/api/admin/clone", { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || d.detail || "克隆失败");
      setCloneResult({ id: d.id, title: d.title });
      setCloneMsg("克隆成功 ✓ 新音色 ID 已生成，可复制填入默认音色");
      setAuditionUrl("");
      setCloneFile(null);
    } catch (e: any) {
      setCloneMsg("错误：" + (e?.message || String(e)));
    } finally {
      setCloning(false);
    }
  }

  async function audition(voiceId: string) {
    setAuditioning(true);
    setAuditionUrl("");
    setCloneMsg("");
    try {
      const r = await fetch("/api/admin/preview-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: cloneProvider || activeProvider,
          voice: voiceId,
          text: auditionText,
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || d.detail || `试听失败 (${r.status})`);
      }
      const blob = await r.blob();
      setAuditionUrl(URL.createObjectURL(blob));
    } catch (e: any) {
      setCloneMsg("试听错误：" + (e?.message || String(e)));
    } finally {
      setAuditioning(false);
    }
  }

  if (authed === null) {
    return (
      <main className="container">
        <p className="notice">加载中…</p>
      </main>
    );
  }

  if (!authed) {
    return (
      <main className="container" style={{ maxWidth: 420 }}>
        <div className="header">
          <div className="brand">
            <span className="dot" />
            内部控制台
          </div>
        </div>
        <div className="card">
          <label>管理员密码</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()}
            placeholder="输入 ADMIN_PASSWORD"
          />
          {loginError && <div className="error">{loginError}</div>}
          <div style={{ marginTop: 16 }}>
            <button className="btn" onClick={login}>
              登录
            </button>
          </div>
          <p className="notice" style={{ marginTop: 16 }}>
            密码在服务端环境变量 <code>ADMIN_PASSWORD</code> 中配置。
          </p>
        </div>
        <div className="footer">
          <a href="/">← 返回前台</a>
        </div>
      </main>
    );
  }

  const cloneProviders = providers.filter((p) => p.capabilities.clone);

  return (
    <main className="container" style={{ maxWidth: 960 }}>
      <div className="header">
        <div className="brand">
          <span className="dot" />
          内部控制台
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/" className="btn ghost small">
            前台
          </a>
          <a href="/batch" className="btn ghost small">
            批量
          </a>
          <button className="btn ghost small" onClick={logout}>
            退出
          </button>
        </div>
      </div>

      {/* 供应商管理 */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <b>供应商管理</b>
          <span className="badge" style={{ color: "var(--accent-2)" }}>
            当前：{providers.find((p) => p.id === activeProvider)?.name || activeProvider || "…"}
          </span>
        </div>
        {provMsg && (
          <div
            className="notice"
            style={{ marginBottom: 12, color: provMsg.startsWith("错误") || provMsg.includes("错误") ? "var(--danger)" : "var(--accent-2)" }}
          >
            {provMsg}
          </div>
        )}

        {providers.map((p) => {
          const isActive = p.id === activeProvider;
          const cfg = configs[p.id] || {};
          return (
            <div
              key={p.id}
              style={{
                border: `1px solid ${isActive ? "var(--accent)" : "var(--border)"}`,
                borderRadius: 10,
                padding: 14,
                marginBottom: 12,
                background: "var(--panel-2)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <b>{p.name}</b>{" "}
                  {isActive && <span className="badge admin">使用中</span>}
                  <div className="notice" style={{ marginTop: 2 }}>
                    {p.description}
                    {p.docsUrl && (
                      <>
                        {" · "}
                        <a href={p.docsUrl} target="_blank" rel="noreferrer">
                          文档
                        </a>
                      </>
                    )}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {!isActive && (
                    <button className="btn ghost small" onClick={() => switchActive(p.id)}>
                      设为当前
                    </button>
                  )}
                  <button className="btn ghost small" onClick={() => preview(p.id)} disabled={previewing}>
                    试听
                  </button>
                  {p.capabilities.voices && (
                    <button className="btn ghost small" onClick={() => loadVoices(p.id)} disabled={loadingVoices}>
                      拉音色
                    </button>
                  )}
                </div>
              </div>

              <div className="row" style={{ marginTop: 12 }}>
                {p.fields.map((f) => (
                  <div className="field" key={f.key}>
                    <label>
                      {f.label}
                      {f.required && <span style={{ color: "var(--danger)" }}> *</span>}
                      {cfg[f.key] && (
                        <span style={{ color: "var(--accent-2)", marginLeft: 6 }}>
                          已配置{cfg[f.key].startsWith("••") ? `（${cfg[f.key]}）` : ""}
                        </span>
                      )}
                    </label>
                    <input
                      type={f.secret ? "password" : "text"}
                      placeholder={f.secret && cfg[f.key] ? "留空则不修改" : f.placeholder || ""}
                      value={editing[p.id]?.[f.key] || ""}
                      onChange={(e) =>
                        setEditing((prev) => ({
                          ...prev,
                          [p.id]: { ...(prev[p.id] || {}), [f.key]: e.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10 }}>
                <button className="btn small" onClick={() => saveProvider(p.id)} disabled={savingProv}>
                  保存此供应商配置
                </button>
              </div>
            </div>
          );
        })}

        {previewUrl && (
          <audio src={previewUrl} controls style={{ marginTop: 8 }} autoPlay />
        )}
        <p className="notice" style={{ marginTop: 8 }}>
          密钥类字段留空表示不修改；保存后立即生效（内存级，重启恢复环境变量默认值）。
        </p>
      </div>

      {/* 语音克隆 */}
      {cloneProviders.length > 0 && (
        <div className="card">
          <b>语音克隆（上传参考音频）</b>
          <p className="notice" style={{ marginTop: 4 }}>
            上传一段清晰的参考音频（建议 10~30 秒，单人、无背景音），生成专属音色。支持：
            {cloneProviders.map((p) => p.name).join("、")}
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <div className="field">
              <label>供应商</label>
              <select value={cloneProvider || activeProvider} onChange={(e) => setCloneProvider(e.target.value)}>
                {cloneProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>音色名称</label>
              <input value={cloneTitle} onChange={(e) => setCloneTitle(e.target.value)} placeholder="我的音色" />
            </div>
            <div className="field">
              <label>描述（可选）</label>
              <input value={cloneDesc} onChange={(e) => setCloneDesc(e.target.value)} placeholder="备注" />
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <label>参考音频文件（wav/mp3，≤20MB）</label>
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => setCloneFile(e.target.files?.[0] || null)}
            />
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center" }}>
            <button className="btn small" onClick={doClone} disabled={cloning}>
              {cloning ? "克隆中…" : "开始克隆"}
            </button>
            {cloneResult && (
              <span className="notice" style={{ color: "var(--accent-2)" }}>
                新音色 ID：<code>{cloneResult.id}</code>{" "}
                <button
                  className="btn ghost small"
                  onClick={() => navigator.clipboard?.writeText(cloneResult.id)}
                >
                  复制
                </button>
              </span>
            )}
          </div>

          {/* 克隆后即时试听 */}
          {cloneResult && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
              <label>试听文本（用新音色合成验证效果）</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  value={auditionText}
                  onChange={(e) => setAuditionText(e.target.value)}
                  placeholder="输入试听文本"
                />
                <button
                  className="btn small"
                  onClick={() => audition(cloneResult.id)}
                  disabled={auditioning}
                  style={{ whiteSpace: "nowrap" }}
                >
                  {auditioning ? "合成中…" : "试听新音色"}
                </button>
              </div>
              {auditionUrl && <audio src={auditionUrl} controls autoPlay style={{ marginTop: 10 }} />}
            </div>
          )}

          {cloneMsg && (
            <div
              className="notice"
              style={{ marginTop: 10, color: cloneMsg.startsWith("错误") ? "var(--danger)" : "var(--accent-2)" }}
            >
              {cloneMsg}
            </div>
          )}
        </div>
      )}

      {/* 音色列表 */}
      {(voices.length > 0 || voicesError) && (
        <div className="card">
          <b>音色列表</b>
          {voicesError && <div className="error">{voicesError}</div>}
          <div style={{ marginTop: 10 }}>
            {voices.map((v) => (
              <div className="voice-item" key={v.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>{v.title}</div>
                  <div className="meta">
                    {v.id} · {(v.languages || []).join(", ") || "未知语言"} · {v.visibility}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn ghost small" onClick={() => audition(v.id)} disabled={auditioning}>
                    试听
                  </button>
                  <button className="btn ghost small" onClick={() => navigator.clipboard?.writeText(v.id)}>
                    复制 ID
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 概览 */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <b>用量概览</b>
          <button className="btn ghost small" onClick={loadData}>
            刷新
          </button>
        </div>
        <div className="stat-grid">
          <div className="stat">
            <div className="num">{stats?.totalRequests ?? 0}</div>
            <div className="lbl">总请求数</div>
          </div>
          <div className="stat">
            <div className="num">{stats?.totalChars ?? 0}</div>
            <div className="lbl">总合成字数</div>
          </div>
          <div className="stat">
            <div className="num">{stats?.failedRequests ?? 0}</div>
            <div className="lbl">失败次数</div>
          </div>
          <div className="stat">
            <div className="num">{stats?.guestMaxChars ?? 1000}</div>
            <div className="lbl">未登录字数上限</div>
          </div>
          <div className="stat">
            <div className="num">{stats?.userMaxChars ?? 5000}</div>
            <div className="lbl">登录字数上限</div>
          </div>
        </div>
        <p className="notice" style={{ marginTop: 12 }}>
          注：统计为进程内存级，重启清零；生产环境建议接入 Redis / 数据库持久化。
        </p>
      </div>

      {/* 运行时配置 */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <b>运行时配置</b>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn ghost small" onClick={resetConfig} disabled={savingConfig}>
              重置默认
            </button>
            <button className="btn small" onClick={saveConfig} disabled={savingConfig}>
              {savingConfig ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
        {config && (
          <div className="row">
            <div className="field">
              <label>单段最大字数（分段大小）</label>
              <input
                type="number"
                value={config.chunkMax}
                min={100}
                max={2000}
                onChange={(e) => setConfig({ ...config, chunkMax: parseInt(e.target.value || "0", 10) })}
              />
            </div>
            <div className="field">
              <label>并发合成段数</label>
              <input
                type="number"
                value={config.concurrency}
                min={1}
                max={8}
                onChange={(e) => setConfig({ ...config, concurrency: parseInt(e.target.value || "0", 10) })}
              />
            </div>
            <div className="field">
              <label>未登录字数上限</label>
              <input
                type="number"
                value={config.guestMaxChars}
                min={100}
                max={100000}
                onChange={(e) => setConfig({ ...config, guestMaxChars: parseInt(e.target.value || "0", 10) })}
              />
            </div>
            <div className="field">
              <label>登录用户字数上限</label>
              <input
                type="number"
                value={config.userMaxChars}
                min={100}
                max={1000000}
                onChange={(e) => setConfig({ ...config, userMaxChars: parseInt(e.target.value || "0", 10) })}
              />
            </div>
          </div>
        )}
        {configMsg && (
          <div
            className="notice"
            style={{ marginTop: 12, color: configMsg.startsWith("错误") ? "var(--danger)" : "var(--accent-2)" }}
          >
            {configMsg}
          </div>
        )}
      </div>

      {/* 最近请求 */}
      <div className="card">
        <b>最近请求（最多 100 条）</b>
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>时间</th>
                <th>身份</th>
                <th>字数</th>
                <th>音色</th>
                <th>耗时</th>
                <th>状态</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {(stats?.recent || []).map((r, i) => (
                <tr key={i}>
                  <td>{new Date(r.ts).toLocaleTimeString()}</td>
                  <td>{r.role === "guest" ? "未登录" : r.name || r.role}</td>
                  <td>{r.chars}</td>
                  <td title={r.voice}>{r.voice ? r.voice.slice(0, 12) + "…" : "-"}</td>
                  <td>{r.ms}ms</td>
                  <td style={{ color: r.ok ? "var(--accent-2)" : "var(--danger)" }}>{r.ok ? "成功" : "失败"}</td>
                  <td>{r.ip}</td>
                </tr>
              ))}
              {(!stats?.recent || stats.recent.length === 0) && (
                <tr>
                  <td colSpan={7} style={{ color: "var(--muted)" }}>
                    暂无请求记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

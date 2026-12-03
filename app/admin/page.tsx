"use client";

import { useEffect, useState } from "react";

type Stats = {
  totalRequests: number;
  totalChars: number;
  failedRequests: number;
  guestMaxChars: number;
  userMaxChars: number;
  model: string;
  recent: {
    ts: number;
    role: string;
    name?: string;
    chars: number;
    voice: string;
    ok: boolean;
    ip: string;
    ms: number;
  }[];
};

type Voice = {
  id: string;
  title: string;
  languages: string[];
  visibility: string;
  samples: number;
};

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [stats, setStats] = useState<Stats | null>(null);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voicesError, setVoicesError] = useState("");
  const [loadingVoices, setLoadingVoices] = useState(false);

  async function checkAuth() {
    const r = await fetch("/api/me");
    const me = await r.json();
    setAuthed(me.role === "admin");
    if (me.role === "admin") loadData();
  }

  useEffect(() => {
    checkAuth();
  }, []);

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
    setVoices([]);
  }

  async function loadData() {
    try {
      const r = await fetch("/api/admin/stats");
      if (r.ok) setStats(await r.json());
    } catch {}
  }

  async function loadVoices() {
    setLoadingVoices(true);
    setVoicesError("");
    try {
      const r = await fetch("/api/admin/voices");
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "加载失败");
      setVoices(d.items || []);
    } catch (e: any) {
      setVoicesError(e?.message || String(e));
    } finally {
      setLoadingVoices(false);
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

  return (
    <main className="container">
      <div className="header">
        <div className="brand">
          <span className="dot" />
          内部控制台
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/" className="btn ghost small">
            前台
          </a>
          <button className="btn ghost small" onClick={logout}>
            退出
          </button>
        </div>
      </div>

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
          <div className="stat">
            <div className="num" style={{ fontSize: 18 }}>
              {stats?.model ?? "-"}
            </div>
            <div className="lbl">当前模型</div>
          </div>
        </div>
        <p className="notice" style={{ marginTop: 12 }}>
          注：统计为进程内存级，重启清零；生产环境建议接入 Redis / 数据库持久化。
        </p>
      </div>

      {/* 音色管理 */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <b>音色列表（Fish 账号下）</b>
          <button className="btn ghost small" onClick={loadVoices} disabled={loadingVoices}>
            {loadingVoices ? "加载中…" : "拉取音色"}
          </button>
        </div>
        {voicesError && <div className="error">{voicesError}</div>}
        {voices.length === 0 && !voicesError && (
          <p className="notice">点击「拉取音色」从 Fish Audio 获取你的音色 model 列表。</p>
        )}
        {voices.map((v) => (
          <div className="voice-item" key={v.id}>
            <div>
              <div style={{ fontWeight: 600 }}>{v.title}</div>
              <div className="meta">
                {v.id} · {(v.languages || []).join(", ") || "未知语言"} · {v.visibility}
              </div>
            </div>
            <button
              className="btn ghost small"
              onClick={() => navigator.clipboard?.writeText(v.id)}
            >
              复制 ID
            </button>
          </div>
        ))}
        <p className="notice" style={{ marginTop: 12 }}>
          将某个音色的 ID 填入服务端环境变量 <code>FISH_DEFAULT_REFERENCE_ID</code>，即成为前台默认音色。
        </p>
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
                  <td title={r.voice}>{r.voice ? r.voice.slice(0, 8) + "…" : "-"}</td>
                  <td>{r.ms}ms</td>
                  <td style={{ color: r.ok ? "var(--accent-2)" : "var(--danger)" }}>
                    {r.ok ? "成功" : "失败"}
                  </td>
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

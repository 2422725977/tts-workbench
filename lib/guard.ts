import { NextRequest, NextResponse } from "next/server";
import { getSession } from "./auth";
import { SESSION_COOKIE } from "./session";

const WINDOW_MS = 60 * 1000; // 1 分钟窗口
const MAX_REQUESTS = 10; // 每分钟最多 10 次合成

type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string): { ok: boolean; remaining: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.reset) {
    buckets.set(key, { count: 1, reset: now + WINDOW_MS });
    return { ok: true, remaining: MAX_REQUESTS - 1 };
  }
  if (b.count >= MAX_REQUESTS) {
    return { ok: false, remaining: 0 };
  }
  b.count++;
  return { ok: true, remaining: MAX_REQUESTS - b.count };
}

/** 从请求里取客户端标识（IP 或会话） */
export function clientKey(req: NextRequest): string {
  const session = getSession(req);
  if (session && session.role !== "guest") return `user:${session.name || session.role}`;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  return `ip:${ip}`;
}

/** 管理接口鉴权：仅 admin 会话可访问 */
export function requireAdmin(req: NextRequest): NextResponse | null {
  const session = getSession(req);
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "未授权，请先登录控制台" }, { status: 401 });
  }
  return null;
}

export { SESSION_COOKIE };

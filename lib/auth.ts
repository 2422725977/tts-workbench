import { NextRequest } from "next/server";
import { decodeSession, Session, SESSION_COOKIE } from "./session";

export function getSession(req: NextRequest): Session | null {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  return decodeSession(token);
}

export function guestMaxChars(): number {
  return parseInt(process.env.GUEST_MAX_CHARS || "1000", 10);
}

export function userMaxChars(): number {
  return parseInt(process.env.USER_MAX_CHARS || "5000", 10);
}

/** 根据会话计算当前用户允许的最大字数 */
export function maxCharsFor(session: Session | null): number {
  if (!session || session.role === "guest") return guestMaxChars();
  if (session.role === "admin") return Number.MAX_SAFE_INTEGER;
  return userMaxChars();
}

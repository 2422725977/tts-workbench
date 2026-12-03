import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";

export const runtime = "nodejs";

/** 返回当前会话信息与额度，供前端展示 */
export async function GET(req: NextRequest) {
  const session = getSession(req);
  const role = session?.role || "guest";
  return NextResponse.json({
    role,
    name: session?.name || null,
    maxChars: maxCharsFor(session) === Number.MAX_SAFE_INTEGER ? -1 : maxCharsFor(session),
    model: process.env.FISH_MODEL || "s3-pro",
    defaultReferenceId: process.env.FISH_DEFAULT_REFERENCE_ID || "",
  });
}

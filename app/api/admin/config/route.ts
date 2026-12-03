import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getConfig, updateConfig, resetConfig } from "@/lib/config";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json(getConfig());
}

export async function PUT(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }
  const result = updateConfig(body || {});
  if (!result.ok) {
    return NextResponse.json({ error: result.errors.join("；"), config: result.config }, { status: 400 });
  }
  return NextResponse.json({ ok: true, config: result.config });
}

export async function POST(req: NextRequest) {
  // 重置为默认
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, config: resetConfig() });
}

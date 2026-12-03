import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { listProviders } from "@/lib/providers";
import {
  getActiveId,
  setActiveId,
  getAllConfigMasked,
  updateProviderConfig,
  resetProviderConfig,
} from "@/lib/providerStore";

export const runtime = "nodejs";

/** 列出所有供应商元信息 + 当前激活 + 脱敏配置 */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json({
    providers: listProviders(),
    active: getActiveId(),
    configs: getAllConfigMasked(),
  });
}

/** 更新：{ active?: string, config?: { providerId, patch } } */
export async function PUT(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (body.active) {
    const r = setActiveId(String(body.active));
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  }

  if (body.config && body.config.providerId) {
    const r = updateProviderConfig(String(body.config.providerId), body.config.patch || {});
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    active: getActiveId(),
    configs: getAllConfigMasked(),
  });
}

/** 重置全部供应商配置为默认 */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  resetProviderConfig();
  return NextResponse.json({ ok: true, configs: getAllConfigMasked() });
}

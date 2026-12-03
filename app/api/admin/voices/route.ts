import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getActiveId, getProviderConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";

export const runtime = "nodejs";

/** 拉取当前（或指定）供应商的音色列表 */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("provider") || getActiveId();
  const provider = getProvider(id);
  if (!provider) {
    return NextResponse.json({ error: `未知供应商: ${id}` }, { status: 400 });
  }
  if (!provider.listVoices) {
    return NextResponse.json({ error: `供应商「${provider.meta.name}」不支持列出音色` }, { status: 400 });
  }

  const cfg = getProviderConfig(id);
  // 校验必填
  for (const f of provider.meta.fields) {
    if (f.required && !cfg[f.key]) {
      return NextResponse.json(
        { error: `缺少必填配置：${f.label}，请先在控制台填写并保存` },
        { status: 400 }
      );
    }
  }

  try {
    const voices = await provider.listVoices(cfg);
    return NextResponse.json({ items: voices, total: voices.length, provider: id });
  } catch (e: any) {
    return NextResponse.json(
      { error: "获取音色失败", detail: String(e?.message || e) },
      { status: 502 }
    );
  }
}

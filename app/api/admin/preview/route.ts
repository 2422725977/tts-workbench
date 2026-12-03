import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getActiveId, getProviderConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";

export const runtime = "nodejs";

/** 试听：用当前供应商合成一小段 */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const id = body.provider || getActiveId();
  const provider = getProvider(id);
  if (!provider) return NextResponse.json({ error: `未知供应商: ${id}` }, { status: 400 });

  const cfg = getProviderConfig(id);
  for (const f of provider.meta.fields) {
    if (f.required && !cfg[f.key]) {
      return NextResponse.json({ error: `缺少必填配置：${f.label}` }, { status: 400 });
    }
  }

  const text = (body.text || "你好，这是一段语音试听。").toString().slice(0, 100);
  const voice = (body.voice || cfg.defaultVoice || "").toString();
  const format = (body.format || "mp3").toString();

  try {
    const r = await provider.synthesize(cfg, {
      text,
      voice,
      model: body.model || undefined,
      format: format as any,
      speed: typeof body.speed === "number" ? body.speed : 1.0,
    });
    const ct = r.contentType || (format === "wav" ? "audio/wav" : "audio/mpeg");
    return new Response(r.audio, {
      status: 200,
      headers: { "Content-Type": ct, "Cache-Control": "no-store" },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: "试听失败", detail: String(e?.message || e) },
      { status: 502 }
    );
  }
}

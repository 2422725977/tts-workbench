import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getActiveId, getProviderConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";
import { synthesizeText, missingFields } from "@/lib/synth";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * 用指定音色试听一句话（管理员）。
 * 用于克隆后即时验证效果：body { provider?, voice, text?, format?, model?, speed? }
 */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const providerId = (body.provider || getActiveId()).toString();
  const provider = getProvider(providerId);
  if (!provider) return NextResponse.json({ error: `未知供应商: ${providerId}` }, { status: 400 });

  const cfg = getProviderConfig(providerId);
  const missing = missingFields(providerId, cfg);
  if (missing.length) {
    return NextResponse.json({ error: `缺少必填配置：${missing.join("、")}` }, { status: 400 });
  }

  const voice = (body.voice || "").toString().trim();
  if (!voice) return NextResponse.json({ error: "缺少音色 voice" }, { status: 400 });

  const text = (body.text || "你好，这是用这个音色合成的一段试听，效果如何？").toString().slice(0, 200);
  const format = (body.format || "mp3").toString();
  const speed = typeof body.speed === "number" ? body.speed : 1.0;
  const model = (body.model || "").toString().trim() || undefined;

  try {
    const { audio } = await synthesizeText({
      providerId,
      providerCfg: cfg,
      text,
      voice,
      model,
      format: format as any,
      speed,
    });
    const ct = format === "wav" ? "audio/wav" : format === "opus" ? "audio/ogg" : "audio/mpeg";
    return new Response(audio, {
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

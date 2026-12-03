import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/guard";
import { recordUsage } from "@/lib/usage";
import { getActiveConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";
import { CONTENT_TYPES } from "@/lib/providers/types";
import { synthesizeText, missingFields } from "@/lib/synth";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const start = Date.now();
  const session = getSession(req);
  const role = session?.role || "guest";
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const rl = rateLimit(clientKey(req));
  if (!rl.ok) {
    return NextResponse.json(
      { error: "请求过于频繁，请稍后再试（每分钟最多 10 次）" },
      { status: 429 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const text: string = (body.text || "").toString();
  const speed: number = typeof body.speed === "number" ? body.speed : 1.0;
  const emotion: string = (body.emotion || "").toString().trim();
  const format: string = (body.format || "mp3").toString();
  const model: string = (body.model || "").toString().trim();

  if (!text.trim()) {
    return NextResponse.json({ error: "文本不能为空" }, { status: 400 });
  }

  const limit = maxCharsFor(session);
  const charCount = [...text].length;
  if (charCount > limit) {
    return NextResponse.json(
      {
        error:
          role === "guest"
            ? `未登录用户单次最多 ${limit} 字，当前 ${charCount} 字。登录后可提升额度。`
            : `单次最多 ${limit} 字，当前 ${charCount} 字。`,
        limit,
        current: charCount,
      },
      { status: 413 }
    );
  }

  const { id: providerId, config: providerCfg } = getActiveConfig();
  const provider = getProvider(providerId);
  if (!provider) {
    return NextResponse.json({ error: `未配置有效的供应商: ${providerId}` }, { status: 500 });
  }

  const voice: string = (body.voice || providerCfg.defaultVoice || "").toString();

  const missing = missingFields(providerId, providerCfg);
  if (missing.length) {
    return NextResponse.json(
      { error: `供应商「${provider.meta.name}」缺少必填配置：${missing.join("、")}，请在控制台配置` },
      { status: 500 }
    );
  }

  try {
    const { audio, mergedBy, chunks } = await synthesizeText({
      providerId,
      providerCfg,
      text,
      voice,
      model: model || undefined,
      format: format as any,
      speed,
      emotion,
    });

    recordUsage({
      ts: Date.now(),
      role,
      name: session?.name,
      chars: charCount,
      voice: `${providerId}:${voice}`,
      ok: true,
      ip,
      ms: Date.now() - start,
    });

    const contentType = CONTENT_TYPES[format] || "audio/mpeg";

    return new Response(audio, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store",
        "X-Chunks": String(chunks),
        "X-Merged-By": mergedBy,
        "X-Provider": providerId,
      },
    });
  } catch (e: any) {
    recordUsage({
      ts: Date.now(),
      role,
      name: session?.name,
      chars: charCount,
      voice: `${providerId}:${voice}`,
      ok: false,
      ip,
      ms: Date.now() - start,
    });
    return NextResponse.json(
      { error: "合成请求失败", detail: String(e?.message || e) },
      { status: 502 }
    );
  }
}

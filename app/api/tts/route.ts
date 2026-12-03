import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/guard";
import { recordUsage } from "@/lib/usage";
import { splitText } from "@/lib/split";
import { getConfig } from "@/lib/config";
import { getActiveConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";
import { CONTENT_TYPES } from "@/lib/providers/types";
import { mergeAudio } from "@/lib/audioMerge";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 并发上限执行，保持结果顺序 */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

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

  // 解析当前供应商
  const { id: providerId, config: providerCfg } = getActiveConfig();
  const provider = getProvider(providerId);
  if (!provider) {
    return NextResponse.json({ error: `未配置有效的供应商: ${providerId}` }, { status: 500 });
  }

  // 音色：前端指定 > 供应商默认
  const voice: string = (body.voice || providerCfg.defaultVoice || "").toString();

  // 校验必填字段
  for (const f of provider.meta.fields) {
    if (f.required && !providerCfg[f.key]) {
      return NextResponse.json(
        { error: `供应商「${provider.meta.name}」缺少必填配置：${f.label}，请在控制台配置` },
        { status: 500 }
      );
    }
  }

  const cfg = getConfig();
  const chunks = splitText(text, cfg.chunkMax);

  try {
    const buffers = await mapLimit(chunks, cfg.concurrency, async (chunk) => {
      const r = await provider.synthesize(providerCfg, {
        text: chunk,
        voice,
        model: model || undefined,
        format: format as any,
        speed,
        emotion,
      });
      return r.audio;
    });

    const { audio, mergedBy } = await mergeAudio(buffers, format);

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
        "X-Chunks": String(chunks.length),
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

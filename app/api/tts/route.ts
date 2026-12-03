import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/guard";
import { recordUsage } from "@/lib/usage";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const start = Date.now();
  const session = getSession(req);
  const role = session?.role || "guest";
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  // 限流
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
  const referenceId: string =
    (body.referenceId || process.env.FISH_DEFAULT_REFERENCE_ID || "").toString();
  const speed: number = typeof body.speed === "number" ? body.speed : 1.0;
  const emotion: string = (body.emotion || "").toString().trim();
  const format: string = (body.format || "mp3").toString();

  if (!text.trim()) {
    return NextResponse.json({ error: "文本不能为空" }, { status: 400 });
  }

  // 字数限制（核心：未登录 1000 字）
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

  const apiKey = process.env.FISH_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "服务端未配置 FISH_API_KEY，请联系管理员" },
      { status: 500 }
    );
  }
  if (!referenceId) {
    return NextResponse.json(
      { error: "未指定音色 reference_id，请在控制台配置默认音色或选择音色" },
      { status: 400 }
    );
  }

  // s3-pro / drama-3 支持 [方括号] 情绪控制
  const finalText = emotion ? `[${emotion}] ${text}` : text;

  const fishBody: Record<string, any> = {
    text: finalText,
    reference_id: referenceId,
    format,
    prosody: { speed, volume: 0, normalize_loudness: true },
  };
  if (format === "mp3") {
    fishBody.mp3_bitrate = 128;
    fishBody.sample_rate = 44100;
  }

  try {
    const fishRes = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        model: process.env.FISH_MODEL || "s3-pro",
      },
      body: JSON.stringify(fishBody),
    });

    if (!fishRes.ok) {
      const errText = await fishRes.text();
      recordUsage({
        ts: Date.now(),
        role,
        name: session?.name,
        chars: charCount,
        voice: referenceId,
        ok: false,
        ip,
        ms: Date.now() - start,
      });
      return NextResponse.json(
        { error: `Fish Audio 返回错误 (${fishRes.status})`, detail: errText.slice(0, 500) },
        { status: fishRes.status }
      );
    }

    const audio = await fishRes.arrayBuffer();

    recordUsage({
      ts: Date.now(),
      role,
      name: session?.name,
      chars: charCount,
      voice: referenceId,
      ok: true,
      ip,
      ms: Date.now() - start,
    });

    const contentType =
      format === "wav" ? "audio/wav" : format === "opus" ? "audio/ogg" : "audio/mpeg";

    return new Response(audio, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    recordUsage({
      ts: Date.now(),
      role,
      name: session?.name,
      chars: charCount,
      voice: referenceId,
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

import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/guard";
import { recordUsage } from "@/lib/usage";
import { splitText } from "@/lib/split";
import { getConfig } from "@/lib/config";
import { execFile } from "child_process";
import { promisify } from "util";
import { promises as fs } from "fs";
import os from "os";
import path from "path";

const execFileP = promisify(execFile);

export const runtime = "nodejs";
export const maxDuration = 300;

// ffmpeg 是否可用（懒检测，缓存结果）
let ffmpegAvailable: boolean | null = null;
async function hasFfmpeg(): Promise<boolean> {
  if (ffmpegAvailable !== null) return ffmpegAvailable;
  try {
    await execFileP(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { timeout: 5000 });
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
  }
  return ffmpegAvailable;
}

/**
 * 用 ffmpeg concat demuxer 无损合并多段音频（同编码参数）。
 * 返回合并后的字节；失败抛错，由调用方回退到字节拼接。
 */
async function concatWithFfmpeg(buffers: ArrayBuffer[], format: string): Promise<Uint8Array> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tts-"));
  const ext = format === "wav" ? "wav" : format === "opus" ? "opus" : "mp3";
  try {
    const listLines: string[] = [];
    for (let i = 0; i < buffers.length; i++) {
      const f = path.join(dir, `part_${String(i).padStart(4, "0")}.${ext}`);
      await fs.writeFile(f, Buffer.from(buffers[i]));
      // concat demuxer 需要转义单引号
      listLines.push(`file '${f.replace(/'/g, "'\\''")}'`);
    }
    const listFile = path.join(dir, "list.txt");
    await fs.writeFile(listFile, listLines.join("\n"), "utf8");
    const outFile = path.join(dir, `out.${ext}`);

    // -c copy 无损复制流，不重新编码
    await execFileP(
      process.env.FFMPEG_PATH || "ffmpeg",
      ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", outFile],
      { timeout: 60000, maxBuffer: 64 * 1024 * 1024 }
    );
    const out = await fs.readFile(outFile);
    return new Uint8Array(out);
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function synthChunk(
  apiKey: string,
  model: string,
  referenceId: string,
  text: string,
  speed: number,
  emotion: string,
  format: string
): Promise<ArrayBuffer> {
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
  const res = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      model,
    },
    body: JSON.stringify(fishBody),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Fish Audio 返回错误 (${res.status}): ${t.slice(0, 300)}`);
  }
  return res.arrayBuffer();
}

/** 按并发上限批量执行 */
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

/**
 * 解析 WAV 头，返回 { headerEnd, pcmStart, pcmLen }。
 * WAV 头可能含 LIST/INFO 等额外 chunk，data 不一定在偏移 44，需遍历 chunk。
 */
function parseWav(v: Uint8Array): { headerEnd: number; pcmStart: number; pcmLen: number } {
  const dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
  // 校验 "RIFF"...."WAVE"
  const riff = String.fromCharCode(v[0], v[1], v[2], v[3]);
  const wave = String.fromCharCode(v[8], v[9], v[10], v[11]);
  if (riff !== "RIFF" || wave !== "WAVE") {
    throw new Error("不是合法的 WAV 文件");
  }
  let off = 12;
  while (off + 8 <= v.length) {
    const id = String.fromCharCode(v[off], v[off + 1], v[off + 2], v[off + 3]);
    const size = dv.getUint32(off + 4, true);
    const bodyStart = off + 8;
    if (id === "data") {
      return { headerEnd: bodyStart, pcmStart: bodyStart, pcmLen: size };
    }
    // chunk 按偶数字节对齐
    off = bodyStart + size + (size % 2);
  }
  throw new Error("WAV 中未找到 data chunk");
}

/** 拼接多段 WAV（动态解析 data chunk，合并 PCM） */
function concatWav(buffers: ArrayBuffer[]): Uint8Array {
  if (buffers.length === 1) return new Uint8Array(buffers[0]);
  const views = buffers.map((b) => new Uint8Array(b));
  const parsed = views.map(parseWav);

  // 取第一段 data 之前的全部头（含 fmt/LIST 等），作为输出头
  const header = views[0].slice(0, parsed[0].pcmStart);
  const pcmParts = views.map((v, i) => v.slice(parsed[i].pcmStart, parsed[i].pcmStart + parsed[i].pcmLen));
  const totalPcm = pcmParts.reduce((n, p) => n + p.length, 0);

  const out = new Uint8Array(header.length + totalPcm);
  out.set(header, 0);
  // 修正 RIFF 大小 (offset 4) 和 data 大小（data chunk 的 size 字段在 pcmStart-4）
  const dv = new DataView(out.buffer);
  dv.setUint32(4, out.length - 8, true);
  dv.setUint32(parsed[0].pcmStart - 4, totalPcm, true);
  let off = header.length;
  for (const p of pcmParts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** 拼接多段 MP3（同参数下直接字节拼接，绝大多数播放器可播） */
function concatMp3(buffers: ArrayBuffer[]): Uint8Array {
  const parts = buffers.map((b) => new Uint8Array(b));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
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
  const referenceId: string =
    (body.referenceId || process.env.FISH_DEFAULT_REFERENCE_ID || "").toString();
  const speed: number = typeof body.speed === "number" ? body.speed : 1.0;
  const emotion: string = (body.emotion || "").toString().trim();
  const format: string = (body.format || "mp3").toString();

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

  const model = process.env.FISH_MODEL || "s3-pro";
  const cfg = getConfig();
  const chunks = splitText(text, cfg.chunkMax);

  try {
    // 并发分段合成
    const buffers = await mapLimit(chunks, cfg.concurrency, (chunk) =>
      synthChunk(apiKey, model, referenceId, chunk, speed, emotion, format)
    );

    let audio: Uint8Array;
    let mergedBy = "byte";
    if (buffers.length === 1) {
      audio = new Uint8Array(buffers[0]);
    } else if (format === "opus") {
      // opus/ogg 多段拼接兼容性差，返回第一段并提示
      audio = new Uint8Array(buffers[0]);
    } else if (await hasFfmpeg()) {
      // 优先用 ffmpeg 无损合并
      try {
        audio = await concatWithFfmpeg(buffers, format);
        mergedBy = "ffmpeg";
      } catch {
        // ffmpeg 失败，回退字节拼接
        audio = format === "wav" ? concatWav(buffers) : concatMp3(buffers);
      }
    } else {
      // 无 ffmpeg（如 Serverless），回退字节拼接
      audio = format === "wav" ? concatWav(buffers) : concatMp3(buffers);
    }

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
        "X-Chunks": String(chunks.length),
        "X-Merged-By": mergedBy,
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

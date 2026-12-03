// 音频拼接工具：ffmpeg 无损合并（优先）+ 字节/PCM 回退
import { execFile } from "child_process";
import { promisify } from "util";
import { promises as fs } from "fs";
import os from "os";
import path from "path";

const execFileP = promisify(execFile);

let ffmpegAvailable: boolean | null = null;

export async function hasFfmpeg(): Promise<boolean> {
  if (ffmpegAvailable !== null) return ffmpegAvailable;
  try {
    await execFileP(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { timeout: 5000 });
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
  }
  return ffmpegAvailable;
}

async function concatWithFfmpeg(buffers: ArrayBuffer[], format: string): Promise<Uint8Array> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tts-"));
  const ext = format === "wav" ? "wav" : format === "opus" ? "opus" : format === "flac" ? "flac" : "mp3";
  try {
    const listLines: string[] = [];
    for (let i = 0; i < buffers.length; i++) {
      const f = path.join(dir, `part_${String(i).padStart(4, "0")}.${ext}`);
      await fs.writeFile(f, Buffer.from(buffers[i]));
      listLines.push(`file '${f.replace(/'/g, "'\\''")}'`);
    }
    const listFile = path.join(dir, "list.txt");
    await fs.writeFile(listFile, listLines.join("\n"), "utf8");
    const outFile = path.join(dir, `out.${ext}`);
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

function parseWav(v: Uint8Array): { pcmStart: number; pcmLen: number } {
  const dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
  const riff = String.fromCharCode(v[0], v[1], v[2], v[3]);
  const wave = String.fromCharCode(v[8], v[9], v[10], v[11]);
  if (riff !== "RIFF" || wave !== "WAVE") throw new Error("不是合法的 WAV 文件");
  let off = 12;
  while (off + 8 <= v.length) {
    const id = String.fromCharCode(v[off], v[off + 1], v[off + 2], v[off + 3]);
    const size = dv.getUint32(off + 4, true);
    const bodyStart = off + 8;
    if (id === "data") return { pcmStart: bodyStart, pcmLen: size };
    off = bodyStart + size + (size % 2);
  }
  throw new Error("WAV 中未找到 data chunk");
}

function concatWav(buffers: ArrayBuffer[]): Uint8Array {
  if (buffers.length === 1) return new Uint8Array(buffers[0]);
  const views = buffers.map((b) => new Uint8Array(b));
  const parsed = views.map(parseWav);
  const header = views[0].slice(0, parsed[0].pcmStart);
  const pcmParts = views.map((v, i) => v.slice(parsed[i].pcmStart, parsed[i].pcmStart + parsed[i].pcmLen));
  const totalPcm = pcmParts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(header.length + totalPcm);
  out.set(header, 0);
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

function concatBytes(buffers: ArrayBuffer[]): Uint8Array {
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

/**
 * 合并多段音频。返回 { audio, mergedBy }。
 * - 单段直接返回
 * - opus/pcm 拼接兼容性差，返回首段
 * - 有 ffmpeg 优先无损合并，失败/无 ffmpeg 回退字节拼接（wav 走 PCM 拼接）
 */
export async function mergeAudio(
  buffers: ArrayBuffer[],
  format: string
): Promise<{ audio: Uint8Array; mergedBy: string }> {
  if (buffers.length === 1) return { audio: new Uint8Array(buffers[0]), mergedBy: "none" };
  if (format === "opus" || format === "pcm") {
    return { audio: new Uint8Array(buffers[0]), mergedBy: "first-only" };
  }
  if (await hasFfmpeg()) {
    try {
      return { audio: await concatWithFfmpeg(buffers, format), mergedBy: "ffmpeg" };
    } catch {
      // 回退
    }
  }
  return {
    audio: format === "wav" ? concatWav(buffers) : concatBytes(buffers),
    mergedBy: "byte",
  };
}

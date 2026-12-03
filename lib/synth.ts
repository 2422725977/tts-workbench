// 共享合成逻辑：单段合成 + 分段并发 + 合并。供 /api/tts 与批量任务复用。
import { getConfig } from "./config";
import { getProvider } from "./providers";
import { splitText } from "./split";
import { mergeAudio } from "./audioMerge";
import type { TtsFormat } from "./providers/types";

export type SynthOptions = {
  providerId: string;
  providerCfg: Record<string, string>;
  text: string;
  voice: string;
  model?: string;
  format: TtsFormat;
  speed: number;
  emotion?: string;
};

/** 并发上限执行，保持结果顺序 */
export async function mapLimit<T, R>(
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

/** 校验供应商必填字段，返回缺失字段名数组 */
export function missingFields(
  providerId: string,
  cfg: Record<string, string>
): string[] {
  const provider = getProvider(providerId);
  if (!provider) return ["(未知供应商)"];
  return provider.meta.fields
    .filter((f) => f.required && !cfg[f.key])
    .map((f) => f.label);
}

/**
 * 合成一段（可能很长的）文本：按配置分段、并发合成、合并。
 * 返回 { audio, mergedBy, chunks }
 */
export async function synthesizeText(opts: SynthOptions): Promise<{
  audio: Uint8Array;
  mergedBy: string;
  chunks: number;
}> {
  const provider = getProvider(opts.providerId);
  if (!provider) throw new Error(`未知供应商: ${opts.providerId}`);

  const cfg = getConfig();
  const chunks = splitText(opts.text, cfg.chunkMax);

  const buffers = await mapLimit(chunks, cfg.concurrency, async (chunk) => {
    const r = await provider.synthesize(opts.providerCfg, {
      text: chunk,
      voice: opts.voice,
      model: opts.model || undefined,
      format: opts.format,
      speed: opts.speed,
      emotion: opts.emotion,
    });
    return r.audio;
  });

  const { audio, mergedBy } = await mergeAudio(buffers, opts.format);
  return { audio, mergedBy, chunks: chunks.length };
}

// 简单的内存用量统计（进程级，重启清零；生产可换 Redis / DB）
import { getConfig } from "./config";

export type UsageRecord = {
  ts: number;
  role: string;
  name?: string;
  chars: number;
  voice: string;
  ok: boolean;
  ip: string;
  ms: number;
};

const MAX_RECORDS = 500;
const records: UsageRecord[] = [];

const counters = {
  totalRequests: 0,
  totalChars: 0,
  failedRequests: 0,
};

export function recordUsage(r: UsageRecord) {
  records.unshift(r);
  if (records.length > MAX_RECORDS) records.pop();
  counters.totalRequests++;
  counters.totalChars += r.chars;
  if (!r.ok) counters.failedRequests++;
}

export function getStats() {
  const cfg = getConfig();
  return {
    ...counters,
    recent: records.slice(0, 100),
    guestMaxChars: cfg.guestMaxChars,
    userMaxChars: cfg.userMaxChars,
    chunkMax: cfg.chunkMax,
    concurrency: cfg.concurrency,
    model: process.env.FISH_MODEL || "s3-pro",
  };
}

// 批量任务存储（内存级，重启清零）
// 每个任务：一组文本 → 逐条合成 → 打包成 zip 下载
import { randomUUID } from "crypto";

export type BatchItem = {
  index: number;
  text: string;
  status: "pending" | "running" | "done" | "error";
  error?: string;
  bytes?: number;
  filename?: string;
  audio?: Uint8Array; // 合成结果（内存）
};

export type BatchJob = {
  id: string;
  createdAt: number;
  updatedAt: number;
  provider: string;
  format: string;
  voice: string;
  model?: string;
  speed: number;
  status: "pending" | "running" | "done" | "error" | "cancelled";
  total: number;
  done: number;
  failed: number;
  items: BatchItem[];
  error?: string;
};

const jobs = new Map<string, BatchJob>();
const MAX_JOBS = 20;

export function createJob(init: {
  provider: string;
  format: string;
  voice: string;
  model?: string;
  speed: number;
  texts: string[];
}): BatchJob {
  const id = randomUUID();
  const job: BatchJob = {
    id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    provider: init.provider,
    format: init.format,
    voice: init.voice,
    model: init.model,
    speed: init.speed,
    status: "pending",
    total: init.texts.length,
    done: 0,
    failed: 0,
    items: init.texts.map((t, i) => ({ index: i, text: t, status: "pending" })),
  };
  jobs.set(id, job);
  // 淘汰最旧
  if (jobs.size > MAX_JOBS) {
    const oldest = [...jobs.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) jobs.delete(oldest.id);
  }
  return job;
}

export function getJob(id: string): BatchJob | undefined {
  return jobs.get(id);
}

/** 供前端轮询的精简视图（不含音频字节） */
export function jobSummary(job: BatchJob) {
  return {
    id: job.id,
    status: job.status,
    provider: job.provider,
    format: job.format,
    total: job.total,
    done: job.done,
    failed: job.failed,
    error: job.error,
    items: job.items.map((it) => ({
      index: it.index,
      status: it.status,
      error: it.error,
      bytes: it.bytes,
      filename: it.filename,
      preview: it.text.slice(0, 40),
    })),
  };
}

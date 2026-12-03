import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/guard";
import { getActiveConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";
import { createJob, getJob, jobSummary } from "@/lib/batchStore";
import { synthesizeText, missingFields, mapLimit } from "@/lib/synth";
import { recordUsage } from "@/lib/usage";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_ITEMS = 50; // 单次批量最多条数

/** 创建批量任务并后台处理 */
export async function POST(req: NextRequest) {
  const session = getSession(req);
  const role = session?.role || "guest";

  const rl = rateLimit(clientKey(req));
  if (!rl.ok) {
    return NextResponse.json({ error: "请求过于频繁，请稍后再试" }, { status: 429 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  // texts 支持数组，或 textarea 按行拆分
  let texts: string[] = [];
  if (Array.isArray(body.texts)) {
    texts = body.texts.map((t: any) => String(t || "").trim()).filter(Boolean);
  } else if (typeof body.text === "string") {
    texts = body.text
      .split(/\n+/)
      .map((t: string) => t.trim())
      .filter(Boolean);
  }

  if (texts.length === 0) {
    return NextResponse.json({ error: "没有可合成的文本" }, { status: 400 });
  }
  if (texts.length > MAX_ITEMS) {
    return NextResponse.json({ error: `单次批量最多 ${MAX_ITEMS} 条，当前 ${texts.length} 条` }, { status: 400 });
  }

  const limit = maxCharsFor(session);
  const overIdx = texts.findIndex((t) => [...t].length > limit);
  if (overIdx !== -1) {
    return NextResponse.json(
      {
        error: `第 ${overIdx + 1} 条超出单条字数上限 ${limit} 字（当前 ${[...texts[overIdx]].length} 字）`,
        limit,
      },
      { status: 413 }
    );
  }

  const { id: providerId, config: providerCfg } = getActiveConfig();
  const provider = getProvider(providerId);
  if (!provider) return NextResponse.json({ error: `未配置有效供应商: ${providerId}` }, { status: 500 });

  const missing = missingFields(providerId, providerCfg);
  if (missing.length) {
    return NextResponse.json(
      { error: `供应商「${provider.meta.name}」缺少必填配置：${missing.join("、")}` },
      { status: 500 }
    );
  }

  const format: string = (body.format || "mp3").toString();
  const speed: number = typeof body.speed === "number" ? body.speed : 1.0;
  const voice: string = (body.voice || providerCfg.defaultVoice || "").toString();
  const model: string = (body.model || "").toString().trim();

  const job = createJob({ provider: providerId, format, voice, model, speed, texts });

  // 后台异步处理（不阻塞响应）
  runJob(job.id, { providerId, providerCfg, voice, model, format, speed, role, name: session?.name }).catch(
    (e) => {
      const j = getJob(job.id);
      if (j) {
        j.status = "error";
        j.error = String(e?.message || e);
      }
    }
  );

  return NextResponse.json({ id: job.id, total: job.total, status: job.status });
}

async function runJob(
  id: string,
  opts: {
    providerId: string;
    providerCfg: Record<string, string>;
    voice: string;
    model?: string;
    format: string;
    speed: number;
    role: string;
    name?: string;
  }
) {
  const job = getJob(id);
  if (!job) return;
  job.status = "running";

  // 逐条合成（每条内部再分段并发），整体并发 2 条
  await mapLimit(job.items, 2, async (it) => {
    it.status = "running";
    job.updatedAt = Date.now();
    try {
      const { audio } = await synthesizeText({
        providerId: opts.providerId,
        providerCfg: opts.providerCfg,
        text: it.text,
        voice: opts.voice,
        model: opts.model,
        format: opts.format as any,
        speed: opts.speed,
      });
      it.audio = audio;
      it.bytes = audio.byteLength;
      it.filename = `${String(it.index + 1).padStart(3, "0")}.${opts.format}`;
      it.status = "done";
      job.done++;
    } catch (e: any) {
      it.status = "error";
      it.error = String(e?.message || e).slice(0, 200);
      job.failed++;
    }
    job.updatedAt = Date.now();
  });

  job.status = job.failed === job.total ? "error" : "done";
  job.updatedAt = Date.now();

  recordUsage({
    ts: Date.now(),
    role: opts.role,
    name: opts.name,
    chars: job.items.reduce((n, it) => n + [...it.text].length, 0),
    voice: `${opts.providerId}:${opts.voice}`,
    ok: job.failed === 0,
    ip: "-",
    ms: Date.now() - job.createdAt,
  });
}

/** 查询任务状态 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "任务不存在或已过期" }, { status: 404 });
  return NextResponse.json(jobSummary(job));
}

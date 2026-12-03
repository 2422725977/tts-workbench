import { NextRequest, NextResponse } from "next/server";
import { getJob } from "@/lib/batchStore";
import { buildZip } from "@/lib/zip";

export const runtime = "nodejs";

/** 下载批量任务打包 zip */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "任务不存在或已过期" }, { status: 404 });
  if (job.status !== "done" && job.status !== "error") {
    return NextResponse.json({ error: "任务尚未完成" }, { status: 409 });
  }

  const enc = new TextEncoder();
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  for (const it of job.items) {
    if (it.status === "done" && it.audio) {
      entries.push({ name: it.filename || `${it.index + 1}.${job.format}`, data: it.audio });
    }
  }
  // 附带一个清单
  const manifest = job.items
    .map((it) => `${String(it.index + 1).padStart(3, "0")}\t${it.status}\t${it.error || ""}\t${it.text.slice(0, 60)}`)
    .join("\n");
  entries.push({ name: "manifest.txt", data: enc.encode(manifest) });

  if (entries.length <= 1) {
    return NextResponse.json({ error: "没有成功的音频可打包" }, { status: 404 });
  }

  const zip = buildZip(entries);
  return new Response(zip, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zip.byteLength),
      "Content-Disposition": `attachment; filename="tts-batch-${id.slice(0, 8)}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}

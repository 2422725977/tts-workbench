import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getActiveId, getProviderConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_BYTES = 20 * 1024 * 1024; // 20MB

/** 上传参考音频克隆音色（仅管理员） */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "需要 multipart/form-data 上传" }, { status: 400 });
  }

  const providerId = (form.get("provider") as string) || getActiveId();
  const provider = getProvider(providerId);
  if (!provider) return NextResponse.json({ error: `未知供应商: ${providerId}` }, { status: 400 });
  if (!provider.cloneVoice) {
    return NextResponse.json({ error: `供应商「${provider.meta.name}」不支持克隆` }, { status: 400 });
  }

  const cfg = getProviderConfig(providerId);
  for (const f of provider.meta.fields) {
    if (f.required && !cfg[f.key]) {
      return NextResponse.json({ error: `缺少必填配置：${f.label}` }, { status: 400 });
    }
  }

  const file = form.get("audio");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "缺少音频文件字段 audio" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "音频文件超过 20MB" }, { status: 413 });
  }

  const title = ((form.get("title") as string) || "").trim() || `克隆音色-${Date.now()}`;
  const description = ((form.get("description") as string) || "").trim() || undefined;
  const textsRaw = (form.get("texts") as string) || "";
  const texts = textsRaw
    ? textsRaw.split(/\n+/).map((s) => s.trim()).filter(Boolean)
    : undefined;

  try {
    const audio = await file.arrayBuffer();
    const result = await provider.cloneVoice(cfg, {
      title,
      description,
      texts,
      audio,
      filename: (file as File).name || "ref.wav",
      mimeType: file.type || "audio/wav",
    });
    return NextResponse.json({ ok: true, id: result.id, title: result.title, provider: providerId });
  } catch (e: any) {
    return NextResponse.json(
      { error: "克隆失败", detail: String(e?.message || e) },
      { status: 502 }
    );
  }
}

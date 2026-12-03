import { NextRequest, NextResponse } from "next/server";
import { getSession, maxCharsFor } from "@/lib/auth";
import { getActiveId, getProviderConfig } from "@/lib/providerStore";
import { getProvider } from "@/lib/providers";

export const runtime = "nodejs";

/** 返回当前会话信息、额度、当前供应商能力（供前端展示） */
export async function GET(req: NextRequest) {
  const session = getSession(req);
  const role = session?.role || "guest";
  const providerId = getActiveId();
  const provider = getProvider(providerId);
  const cfg = getProviderConfig(providerId);

  return NextResponse.json({
    role,
    name: session?.name || null,
    maxChars: maxCharsFor(session) === Number.MAX_SAFE_INTEGER ? -1 : maxCharsFor(session),
    provider: providerId,
    providerName: provider?.meta.name || providerId,
    capabilities: provider?.meta.capabilities || null,
    models: provider?.meta.capabilities.models || [],
    defaultVoice: cfg.defaultVoice || "",
  });
}

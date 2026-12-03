import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";

export const runtime = "nodejs";

/** 拉取当前账号下的音色列表（GET /model）供控制台选择 */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const apiKey = process.env.FISH_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "服务端未配置 FISH_API_KEY" }, { status: 500 });
  }

  const pageSize = req.nextUrl.searchParams.get("page_size") || "50";
  const pageNumber = req.nextUrl.searchParams.get("page_number") || "1";

  try {
    const res = await fetch(
      `https://api.fish.audio/model?page_size=${pageSize}&page_number=${pageNumber}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    if (!res.ok) {
      const t = await res.text();
      return NextResponse.json(
        { error: `获取音色失败 (${res.status})`, detail: t.slice(0, 300) },
        { status: res.status }
      );
    }
    const data = await res.json();
    // 归一化：只保留前端需要的字段
    const items = (data.items || []).map((m: any) => ({
      id: m._id || m.id,
      title: m.title || m.name || "(未命名)",
      languages: m.languages || [],
      visibility: m.visibility || "",
      samples: m.samples?.length || 0,
    }));
    return NextResponse.json({ items, total: data.total ?? items.length });
  } catch (e: any) {
    return NextResponse.json(
      { error: "请求音色列表失败", detail: String(e?.message || e) },
      { status: 502 }
    );
  }
}

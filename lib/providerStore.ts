// 供应商配置存储（内存级，重启恢复默认；控制台可在线编辑）
// 每个供应商一套配置：{ apiKey, baseUrl, defaultVoice, ... }
import { providerIds, getProvider } from "./providers";

export type ProviderStore = Record<string, Record<string, string>>;

function defaults(): ProviderStore {
  const store: ProviderStore = {};
  for (const id of providerIds()) {
    store[id] = {};
  }
  // 从环境变量初始化 Fish（兼容旧配置）
  if (process.env.FISH_API_KEY) {
    store.fish = {
      apiKey: process.env.FISH_API_KEY,
      baseUrl: process.env.FISH_BASE_URL || "https://api.fish.audio",
      defaultVoice: process.env.FISH_DEFAULT_REFERENCE_ID || "",
    };
  }
  return store;
}

let current: ProviderStore = defaults();

// 当前启用的供应商 id
let activeId: string = process.env.TTS_PROVIDER || "fish";

export function getActiveId(): string {
  return activeId;
}

export function setActiveId(id: string): { ok: boolean; error?: string } {
  if (!getProvider(id)) return { ok: false, error: `未知供应商: ${id}` };
  activeId = id;
  return { ok: true };
}

export function getProviderConfig(id: string): Record<string, string> {
  return { ...(current[id] || {}) };
}

export function getActiveConfig(): { id: string; config: Record<string, string> } {
  return { id: activeId, config: getProviderConfig(activeId) };
}

/** 更新某供应商配置（合并；空字符串表示清除该字段） */
export function updateProviderConfig(
  id: string,
  patch: Record<string, string>
): { ok: boolean; error?: string } {
  if (!getProvider(id)) return { ok: false, error: `未知供应商: ${id}` };
  const next = { ...(current[id] || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === "" || v == null) delete next[k];
    else next[k] = String(v);
  }
  current[id] = next;
  return { ok: true };
}

/** 返回全部供应商配置（脱敏：secret 字段只显示是否已配置） */
export function getAllConfigMasked(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const id of providerIds()) {
    const meta = getProvider(id)!.meta;
    const cfg = current[id] || {};
    const masked: Record<string, string> = {};
    for (const f of meta.fields) {
      const val = cfg[f.key] || "";
      if (f.secret && val) {
        masked[f.key] = "••••••" + val.slice(-4);
      } else {
        masked[f.key] = val;
      }
    }
    out[id] = masked;
  }
  return out;
}

export function resetProviderConfig(): void {
  current = defaults();
}

// 运行时配置（内存级，重启恢复默认；控制台可在线调整）
export type RuntimeConfig = {
  chunkMax: number; // 单段最大字数
  concurrency: number; // 并发合成段数
  guestMaxChars: number; // 未登录单次字数上限
  userMaxChars: number; // 登录用户单次字数上限
};

function defaults(): RuntimeConfig {
  return {
    chunkMax: parseInt(process.env.CHUNK_MAX || "500", 10),
    concurrency: parseInt(process.env.CONCURRENCY || "3", 10),
    guestMaxChars: parseInt(process.env.GUEST_MAX_CHARS || "1000", 10),
    userMaxChars: parseInt(process.env.USER_MAX_CHARS || "5000", 10),
  };
}

let current: RuntimeConfig = defaults();

// 合法范围，防止控制台填出危险值
const BOUNDS: Record<keyof RuntimeConfig, [number, number]> = {
  chunkMax: [100, 2000],
  concurrency: [1, 8],
  guestMaxChars: [100, 100000],
  userMaxChars: [100, 1000000],
};

export function getConfig(): RuntimeConfig {
  return { ...current };
}

export function updateConfig(patch: Partial<RuntimeConfig>): {
  ok: boolean;
  config: RuntimeConfig;
  errors: string[];
} {
  const errors: string[] = [];
  const next = { ...current };
  for (const key of Object.keys(patch) as (keyof RuntimeConfig)[]) {
    const v = patch[key];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      errors.push(`${key} 必须是数字`);
      continue;
    }
    const [min, max] = BOUNDS[key];
    if (v < min || v > max) {
      errors.push(`${key} 需在 ${min}~${max} 之间`);
      continue;
    }
    next[key] = Math.round(v);
  }
  if (errors.length === 0) current = next;
  return { ok: errors.length === 0, config: { ...current }, errors };
}

export function resetConfig(): RuntimeConfig {
  current = defaults();
  return { ...current };
}

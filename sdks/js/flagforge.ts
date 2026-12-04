export interface FlagEvaluationItem {
  flag_key: string;
  enabled: boolean;
  variant: unknown;
  reason: string;
  bucket: number | null;
}

export interface FlagForgeOptions {
  apiKey: string;
  baseUrl?: string;
  ttlMs?: number;
}

export class FlagForgeClient {
  private apiKey: string;
  private baseUrl: string;
  private ttlMs: number;
  private cache = new Map<string, { expiresAt: number; flags: Record<string, FlagEvaluationItem> }>();

  constructor(options: FlagForgeOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl || "http://127.0.0.1:8000").replace(/\/$/, "");
    this.ttlMs = options.ttlMs ?? 10_000;
  }

  async evaluate(
    userId: string,
    attributes: Record<string, unknown> = {},
    flagKeys?: string[]
  ): Promise<Record<string, FlagEvaluationItem>> {
    const cacheKey = `${userId}:${JSON.stringify(attributes)}:${JSON.stringify(flagKeys ?? null)}`;
    const now = Date.now();
    const hit = this.cache.get(cacheKey);
    if (hit && hit.expiresAt > now) {
      return hit.flags;
    }

    try {
      const res = await fetch(`${this.baseUrl}/v1/evaluate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": this.apiKey,
        },
        body: JSON.stringify({
          user_id: userId,
          attributes,
          flag_keys: flagKeys ?? null,
        }),
      });
      if (!res.ok) throw new Error(`FlagForge evaluate failed: ${res.status}`);
      const data = await res.json();
      const flags = (data.flags ?? {}) as Record<string, FlagEvaluationItem>;
      this.cache.set(cacheKey, { expiresAt: now + this.ttlMs, flags });
      return flags;
    } catch {
      return hit ? hit.flags : {};
    }
  }

  async isEnabled(
    flagKey: string,
    userId: string,
    attributes: Record<string, unknown> = {},
    defaultValue = false
  ): Promise<boolean> {
    const flags = await this.evaluate(userId, attributes, [flagKey]);
    const item = flags[flagKey];
    return item ? Boolean(item.enabled) : defaultValue;
  }
}
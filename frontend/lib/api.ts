const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export interface OrgMembership {
  org_id: string;
  org_name: string;
  org_slug: string;
  role: string;
}

export interface UserMe {
  id: string;
  email: string;
  full_name: string;
  organizations: OrgMembership[];
}

export interface Environment {
  id: string;
  name: string;
  key: string;
}

export interface FlagEnvConfig {
  id: string;
  env_id: string;
  enabled: boolean;
  rollout_percentage: number;
  variants_json: Record<string, unknown>[];
  targeting_rules_json: Record<string, unknown>[];
  updated_at: string;
}

export interface Flag {
  id: string;
  key: string;
  name: string;
  type: "boolean" | "multivariate";
  description: string | null;
  created_at: string;
  env_configs: FlagEnvConfig[];
}

export interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  revoked_at: string | null;
  created_at: string;
  raw_key?: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  before_state_json: Record<string, unknown> | null;
  after_state_json: Record<string, unknown> | null;
  created_at: string;
}

export interface FlagEvalResult {
  flag_key: string;
  enabled: boolean;
  variant: unknown;
  reason: string;
  bucket: number | null;
}

export interface EvaluateResponse {
  environment_id: string;
  cache_status: string;
  latency_ms: number;
  flags: Record<string, FlagEvalResult>;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("ff_access_token");
}

export function setToken(token: string) {
  localStorage.setItem("ff_access_token", token);
}

export function clearToken() {
  localStorage.removeItem("ff_access_token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token && !headers["X-API-Key"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  register: (body: { email: string; full_name: string; password: string; org_name: string }) =>
    request<{ access_token: string; refresh_token: string }>("/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<{ access_token: string; refresh_token: string }>("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  me: () => request<UserMe>("/v1/auth/me"),

  listEnvironments: (orgId: string) =>
    request<Environment[]>(`/v1/orgs/${orgId}/environments`),

  listFlags: (orgId: string) =>
    request<Flag[]>(`/v1/orgs/${orgId}/flags`),

  createFlag: (orgId: string, body: { key: string; name: string; type: string; description?: string }) =>
    request<Flag>(`/v1/orgs/${orgId}/flags`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateFlagEnv: (
    orgId: string,
    flagId: string,
    envId: string,
    body: Partial<Pick<FlagEnvConfig, "enabled" | "rollout_percentage" | "targeting_rules_json">>
  ) =>
    request<FlagEnvConfig>(`/v1/orgs/${orgId}/flags/${flagId}/environments/${envId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  listApiKeys: (orgId: string, envId: string) =>
    request<ApiKey[]>(`/v1/orgs/${orgId}/environments/${envId}/api-keys`),

  createApiKey: (orgId: string, envId: string, name: string) =>
    request<ApiKey>(`/v1/orgs/${orgId}/environments/${envId}/api-keys`, {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  revokeApiKey: (orgId: string, envId: string, keyId: string) =>
    request<void>(`/v1/orgs/${orgId}/environments/${envId}/api-keys/${keyId}`, {
      method: "DELETE",
    }),

  listAuditLogs: (orgId: string) =>
    request<AuditLog[]>(`/v1/orgs/${orgId}/audit-logs`),

  evaluate: (apiKey: string, body: { user_id: string; attributes: Record<string, unknown> }, bypassCache = false) =>
    request<EvaluateResponse>(`/v1/evaluate?bypass_cache=${bypassCache}`, {
      method: "POST",
      headers: { "X-API-Key": apiKey },
      body: JSON.stringify(body),
    }),
};
"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiKey, AuditLog } from "@/lib/api";

export function ApiKeysTab({ orgId, envId }: { orgId: string; envId: string }) {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [name, setName] = useState("");
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadKeys = useCallback(async () => {
    try {
      const data = await api.listApiKeys(orgId, envId);
      setKeys(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load API keys");
    }
  }, [orgId, envId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      void api
        .listApiKeys(orgId, envId)
        .then((data) => {
          if (active) setKeys(data);
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : "Failed to load API keys");
        });
    });
    return () => {
      active = false;
    };
  }, [orgId, envId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFreshSecret(null);
    try {
      const created = await api.createApiKey(orgId, envId, name.trim() || "sdk-key");
      setFreshSecret(created.raw_key || null);
      setName("");
      await loadKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create API key");
    }
  }

  async function handleRevoke(keyId: string) {
    setError("");
    try {
      await api.revokeApiKey(orgId, envId, keyId);
      await loadKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to revoke API key");
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate} className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex gap-3">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Key label (e.g., web-app-prod)"
          className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
        />
        <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium">
          Generate Key
        </button>
      </form>

      {freshSecret && (
        <div className="bg-emerald-950/50 border border-emerald-700 rounded-xl p-4">
          <p className="text-xs text-emerald-300 font-medium">
            Copy this API key now—it will not be displayed again:
          </p>
          <code className="block mt-1.5 text-sm font-mono text-white select-all">{freshSecret}</code>
        </div>
      )}

      {error && (
        <div className="text-sm text-rose-400 bg-rose-950/50 border border-rose-900 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
        {keys.map((k) => (
          <div key={k.id} className="p-4 flex items-center justify-between text-sm">
            <div>
              <span className="font-medium">{k.name}</span>
              <code className="ml-3 text-xs bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                {k.key_prefix}••••••••
              </code>
              {k.revoked_at && (
                <span className="ml-3 text-xs text-rose-400">Revoked</span>
              )}
            </div>
            {!k.revoked_at && (
              <button
                onClick={() => handleRevoke(k.id)}
                className="px-3 py-1 text-xs bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800 rounded-lg"
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuditLogsTab({ logs }: { logs: AuditLog[] }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
      {logs.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">No audit events recorded yet.</div>
      ) : (
        logs.map((log) => (
          <div key={log.id} className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-indigo-600/20 text-indigo-300 font-mono font-semibold">
                  {log.action}
                </span>
                <span className="text-slate-400">
                  {log.resource_type} · {log.resource_id}
                </span>
              </div>
              <span className="text-slate-500">{new Date(log.created_at).toLocaleString()}</span>
            </div>
            {(log.before_state_json || log.after_state_json) && (
              <pre className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 text-[11px] font-mono text-slate-300 overflow-x-auto">
                {JSON.stringify({ before: log.before_state_json, after: log.after_state_json }, null, 2)}
              </pre>
            )}
          </div>
        ))
      )}
    </div>
  );
}
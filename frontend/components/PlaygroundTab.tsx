"use client";

import { useState } from "react";
import { api, EvaluateResponse } from "@/lib/api";

interface Props {
  selectedEnvKey: string;
}

export function PlaygroundTab({ selectedEnvKey }: Props) {
  const [apiKey, setApiKey] = useState("");
  const [userId, setUserId] = useState("user_42");
  const [attributesText, setAttributesText] = useState('{"country": "IN", "plan": "pro"}');
  const [bypassCache, setBypassCache] = useState(false);
  const [result, setResult] = useState<EvaluateResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const parsedAttrs = attributesText.trim() ? JSON.parse(attributesText) : {};
      const res = await api.evaluate(
        apiKey.trim(),
        { user_id: userId.trim(), attributes: parsedAttrs },
        bypassCache
      );
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={handleEvaluate} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-base">Live Flag Evaluation Playground</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Calls <code className="text-indigo-300">POST /v1/evaluate</code> for the{" "}
            <strong className="text-slate-200">{selectedEnvKey}</strong> environment.
          </p>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Environment API Key (X-API-Key)</label>
          <input
            required
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={`ff_${selectedEnvKey}_...`}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">User ID (MurmurHash3 bucketing key)</label>
          <input
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Context Attributes (JSON)</label>
          <textarea
            rows={3}
            value={attributesText}
            onChange={(e) => setAttributesText(e.target.value)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={bypassCache}
            onChange={(e) => setBypassCache(e.target.checked)}
            className="accent-indigo-500"
          />
          Bypass Redis cache (force direct PostgreSQL query)
        </label>

        {error && (
          <div className="text-sm text-rose-400 bg-rose-950/50 border border-rose-900 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-sm font-medium"
        >
          {loading ? "Evaluating..." : "Run Evaluation"}
        </button>
      </form>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base">Evaluation Output</h2>
          {result && (
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  result.cache_status === "HIT"
                    ? "bg-emerald-600/20 text-emerald-300"
                    : "bg-amber-600/20 text-amber-300"
                }`}
              >
                Cache: {result.cache_status}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                {result.latency_ms} ms
              </span>
            </div>
          )}
        </div>

        {!result ? (
          <div className="text-sm text-slate-400 py-12 text-center">
            Run an evaluation on the left to inspect flag decisions and hash buckets.
          </div>
        ) : (
          <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-xs font-mono overflow-x-auto text-slate-200">
            {JSON.stringify(result.flags, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
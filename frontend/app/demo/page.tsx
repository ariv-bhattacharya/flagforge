"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { FlagForgeClient, FlagEvaluationItem } from "@/lib/flagforge";

export default function DemoPage() {
  const [apiKey, setApiKey] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("ff_demo_api_key") || "";
  });
  const [userId, setUserId] = useState("student_101");
  const [flagKey, setFlagKey] = useState("new_checkout_flow");
  const [evalItem, setEvalItem] = useState<FlagEvaluationItem | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const runCheck = useCallback(async () => {
    if (!apiKey.trim()) {
      setStatusMsg("Paste an X-API-Key from the API Keys tab first.");
      return;
    }
    setStatusMsg("");
    const client = new FlagForgeClient({
      apiKey: apiKey.trim(),
      baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000",
      ttlMs: 0, // Immediate fetch on button click for live demo visibility
    });
    const flags = await client.evaluate(userId.trim(), { campus: "KIIT", country: "IN" }, [
      flagKey.trim(),
    ]);
    setEvalItem(flags[flagKey.trim()] ?? null);
  }, [apiKey, userId, flagKey]);

  function handleKeyChange(val: string) {
    setApiKey(val);
    localStorage.setItem("ff_demo_api_key", val);
  }

  const featureActive = Boolean(evalItem?.enabled);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold">Live SDK Demo App</h1>
            <p className="text-xs text-slate-400">
              Powered by <code className="text-indigo-300">FlagForgeClient</code> calling{" "}
              <code className="text-indigo-300">POST /v1/evaluate</code>
            </p>
          </div>
          <Link
            href="/dashboard"
            className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Environment API Key</label>
            <input
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder="ff_dev_..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">User ID</label>
            <input
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Flag Key</label>
            <input
              value={flagKey}
              onChange={(e) => setFlagKey(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono"
            />
          </div>
          <div className="md:col-span-3 flex items-center justify-between">
            <span className="text-xs text-rose-400">{statusMsg}</span>
            <button
              onClick={runCheck}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-xs font-medium"
            >
              Evaluate Flag for User
            </button>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Simulated Checkout Experience</span>
            <span
              className={`px-2.5 py-0.5 rounded text-xs font-semibold ${
                featureActive
                  ? "bg-emerald-600/20 text-emerald-300"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {featureActive ? "VARIANT: NEW CHECKOUT (ENABLED)" : "VARIANT: LEGACY CHECKOUT (OFF)"}
            </span>
          </div>

          <p className="text-sm text-slate-300">
            {featureActive
              ? "One-click UPI & instant split-bill checkout is active for this user."
              : "Standard multi-step checkout flow is currently active for this user."}
          </p>

          {evalItem && (
            <div className="pt-2 text-xs font-mono text-slate-400">
              reason={evalItem.reason} · bucket={evalItem.bucket ?? "n/a"}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
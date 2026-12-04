"use client";

import { useState } from "react";
import { api, Environment, Flag } from "@/lib/api";

interface Props {
  orgId: string;
  environments: Environment[];
  selectedEnvId: string;
  flags: Flag[];
  onRefresh: () => Promise<void>;
}

export function FlagsTab({ orgId, environments, selectedEnvId, flags, onRefresh }: Props) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"boolean" | "multivariate">("boolean");
  const [description, setDescription] = useState("");
  const [rolloutDrafts, setRolloutDrafts] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleCreateFlag(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusyId("create");
    try {
      await api.createFlag(orgId, {
        key: key.trim().toLowerCase(),
        name: name.trim(),
        type,
        description: description.trim() || undefined,
      });
      setKey("");
      setName("");
      setDescription("");
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create flag");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggle(flag: Flag, currentEnabled: boolean) {
    setError("");
    setBusyId(flag.id);
    try {
      await api.updateFlagEnv(orgId, flag.id, selectedEnvId, { enabled: !currentEnabled });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to toggle flag");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveRollout(flag: Flag, pct: number) {
    setError("");
    setBusyId(flag.id);
    try {
      await api.updateFlagEnv(orgId, flag.id, selectedEnvId, { rollout_percentage: pct });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update rollout");
    } finally {
      setBusyId(null);
    }
  }

  const activeEnv = environments.find((e) => e.id === selectedEnvId);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateFlag}
        className="bg-slate-900 border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs text-slate-400 mb-1">Flag Key (snake_case)</label>
          <input
            required
            pattern="[a-z0-9_-]+"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="new_checkout_flow"
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Display Name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New Checkout Flow"
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "boolean" | "multivariate")}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
          >
            <option value="boolean">Boolean</option>
            <option value="multivariate">Multivariate</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Description</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes"
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busyId === "create"}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-sm font-medium"
        >
          {busyId === "create" ? "Creating..." : "+ Create Flag"}
        </button>
      </form>

      {error && (
        <div className="text-sm text-rose-400 bg-rose-950/50 border border-rose-900 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {flags.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
            No flags created yet. Create your first feature flag above.
          </div>
        ) : (
          flags.map((flag) => {
            const cfg = flag.env_configs.find((c) => c.env_id === selectedEnvId);
            const enabled = cfg?.enabled ?? false;
            const currentPct = rolloutDrafts[flag.id] ?? cfg?.rollout_percentage ?? 0;

            return (
              <div
                key={flag.id}
                className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-base">{flag.name}</span>
                    <code className="text-xs px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                      {flag.key}
                    </code>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {flag.type}
                    </span>
                  </div>
                  {flag.description && (
                    <p className="text-xs text-slate-400 mt-1">{flag.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">
                      Rollout ({activeEnv?.key}): <strong className="text-slate-100">{currentPct}%</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={currentPct}
                      onChange={(e) =>
                        setRolloutDrafts((prev) => ({ ...prev, [flag.id]: Number(e.target.value) }))
                      }
                      className="w-28 accent-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={busyId === flag.id}
                      onClick={() => handleSaveRollout(flag, currentPct)}
                      className="px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 rounded-md"
                    >
                      Save %
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === flag.id}
                    onClick={() => handleToggle(flag, enabled)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      enabled
                        ? "bg-emerald-600/20 text-emerald-300 border border-emerald-600/50 hover:bg-emerald-600/30"
                        : "bg-slate-800 text-slate-400 border border-slate-700 hover:text-white"
                    }`}
                  >
                    {enabled ? "ON (Enabled)" : "OFF (Kill Switch)"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
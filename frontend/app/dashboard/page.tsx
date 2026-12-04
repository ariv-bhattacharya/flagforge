"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FlagsTab } from "@/components/FlagsTab";
import { PlaygroundTab } from "@/components/PlaygroundTab";
import { ApiKeysTab, AuditLogsTab } from "@/components/KeysAndAuditTabs";
import { api, AuditLog, clearToken, Environment, Flag, UserMe } from "@/lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserMe | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [selectedEnvId, setSelectedEnvId] = useState<string>("");
  const [flags, setFlags] = useState<Flag[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<"flags" | "playground" | "keys" | "audit">("flags");

  const loadWorkspaceData = useCallback(async (orgId: string, preferredEnvId?: string) => {
    const [envs, flagList, logs] = await Promise.all([
      api.listEnvironments(orgId),
      api.listFlags(orgId),
      api.listAuditLogs(orgId),
    ]);
    setEnvironments(envs);
    setFlags(flagList);
    setAuditLogs(logs);

    if (envs.length > 0) {
      const exists = preferredEnvId && envs.some((e) => e.id === preferredEnvId);
      setSelectedEnvId(exists ? preferredEnvId : envs[0].id);
    }
  }, []);

  useEffect(() => {
    api
      .me()
      .then(async (meData) => {
        setUser(meData);
        const firstOrg = meData.organizations[0]?.org_id;
        if (firstOrg) {
          setSelectedOrgId(firstOrg);
          await loadWorkspaceData(firstOrg);
        }
      })
      .catch(() => {
        clearToken();
        router.replace("/login");
      });
  }, [router, loadWorkspaceData]);

  async function handleOrgChange(newOrgId: string) {
    setSelectedOrgId(newOrgId);
    await loadWorkspaceData(newOrgId);
  }

  if (!user || !selectedOrgId) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 p-8">Loading workspace...</div>;
  }

  const activeEnv = environments.find((e) => e.id === selectedEnvId);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight">FlagForge</h1>
            <p className="text-xs text-slate-400">
              {user.full_name} ({user.email})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedOrgId}
              onChange={(e) => handleOrgChange(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs"
            >
              {user.organizations.map((m) => (
                <option key={m.org_id} value={m.org_id}>
                  {m.org_name} ({m.role})
                </option>
              ))}
            </select>

            <select
              value={selectedEnvId}
              onChange={(e) => setSelectedEnvId(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono"
            >
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  env: {env.key}
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                clearToken();
                router.push("/login");
              }}
              className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg"
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 flex gap-6 text-sm">
          {(
            [
              ["flags", "Feature Flags"],
              ["playground", "Live Playground"],
              ["keys", "API Keys"],
              ["audit", "Audit Logs"],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              onClick={() => setActiveTab(tabKey)}
              className={`py-2.5 border-b-2 transition font-medium ${
                activeTab === tabKey
                  ? "border-indigo-500 text-white"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {activeTab === "flags" && (
          <FlagsTab
            orgId={selectedOrgId}
            environments={environments}
            selectedEnvId={selectedEnvId}
            flags={flags}
            onRefresh={() => loadWorkspaceData(selectedOrgId, selectedEnvId)}
          />
        )}
        {activeTab === "playground" && (
          <PlaygroundTab selectedEnvKey={activeEnv?.key || "dev"} />
        )}
        {activeTab === "keys" && selectedEnvId && (
          <ApiKeysTab orgId={selectedOrgId} envId={selectedEnvId} />
        )}
        {activeTab === "audit" && <AuditLogsTab logs={auditLogs} />}
      </main>
    </div>
  );
}
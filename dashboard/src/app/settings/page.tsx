'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Sliders,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  checkServicesHealth,
  clearAllDemoData,
  exportAllDemoData,
  seedSampleTraffic,
  testCollectorConnection,
  type ServiceHealth,
} from '@/lib/api';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  resetSettings,
  saveSettings,
  type RefreshIntervalSec,
  type ReplaySettings,
} from '@/lib/settings';

export default function SettingsPage() {
  const [form, setForm] = useState<ReplaySettings>(DEFAULT_SETTINGS);
  const [toast, setToast] = useState<{ type: 'success' | 'danger'; text: string } | null>(
    null
  );
  const [testingCollector, setTestingCollector] = useState<boolean>(false);
  const [collectorStatus, setCollectorStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [serviceHealth, setServiceHealth] = useState<ServiceHealth[]>([]);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const showToast = useCallback((type: 'success' | 'danger', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const status = await checkServicesHealth();
      setServiceHealth(status);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    setForm(loadSettings());
    refreshHealth();
  }, [refreshHealth]);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    saveSettings(form);
    showToast('success', 'Settings saved & applied across all tabs.');
    refreshHealth();
  };

  const handleReset = () => {
    const defaults = resetSettings();
    setForm(defaults);
    setCollectorStatus(null);
    showToast('success', 'Settings reset to defaults.');
  };

  const handleTestCollector = async () => {
    setTestingCollector(true);
    try {
      const result = await testCollectorConnection(form.collectorApiUrl);
      setCollectorStatus(result);
    } finally {
      setTestingCollector(false);
    }
  };

  const handleExport = () => {
    const json = exportAllDemoData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project-replay-export-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'Exported traces and settings JSON.');
  };

  const handleSeedTraffic = () => {
    const count = seedSampleTraffic();
    showToast('success', `Seeded ${count} sample traces (200 OK & 504 crashes).`);
  };

  const handleConfirmClear = () => {
    clearAllDemoData();
    setConfirmClear(false);
    showToast('danger', 'All local demo traces and logs cleared.');
  };

  const getHealthBadge = (serviceName: string) => {
    const entry = serviceHealth.find((s) => s.name === serviceName);
    if (!entry) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[11px] text-slate-400">
          Checking...
        </span>
      );
    }
    if (entry.online) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Healthy
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
        Offline
      </span>
    );
  };

  return (
    <AppShell>
      <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-5">
        {/* Header & Save Controls */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Settings
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Configure data sources, microservice endpoints, SLA alert thresholds, and local retention.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {toast && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  toast.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-red-500/40 bg-red-500/15 text-red-300'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {toast.text}
              </span>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:bg-[#162033] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500"
            >
              <Save className="h-3.5 w-3.5" />
              Save Changes
            </button>
          </div>
        </div>

        {/* 1. Data Source & Environment Mode */}
        <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
          <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3.5">
            <Database className="h-4 w-4 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Data Source &amp; Environment Mode
              </h2>
              <p className="text-xs text-slate-400">
                Choose between in-browser Demo traces or your live Collector / PostgreSQL Query API
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {/* Mode Toggle */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, dataMode: 'demo' }))}
                className={`rounded-xl border p-3.5 text-left transition ${
                  form.dataMode === 'demo'
                    ? 'border-blue-500/60 bg-blue-600/15 ring-1 ring-blue-500/30'
                    : 'border-[#233048] bg-[#0b1120] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    Demo / Local Mode
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      form.dataMode === 'demo' ? 'bg-blue-400' : 'bg-slate-600'
                    }`}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Uses seeded demo traces plus live checkouts triggered from the header.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, dataMode: 'live' }))}
                className={`rounded-xl border p-3.5 text-left transition ${
                  form.dataMode === 'live'
                    ? 'border-emerald-500/60 bg-emerald-600/15 ring-1 ring-emerald-500/30'
                    : 'border-[#233048] bg-[#0b1120] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    Live Backend Mode
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      form.dataMode === 'live' ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Queries your Express + Prisma + PostgreSQL Collector API (falls back if offline).
                </p>
              </button>
            </div>

            {/* Collector API URL + Test Connection */}
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Collector API Base URL
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <input
                  type="url"
                  value={form.collectorApiUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, collectorApiUrl: e.target.value }))
                  }
                  placeholder="http://localhost:5000"
                  className="min-w-[260px] flex-1 rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleTestCollector}
                  disabled={testingCollector}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033] disabled:opacity-50"
                >
                  {testingCollector ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5 text-cyan-400" />
                  )}
                  Test Connection
                </button>

                {collectorStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      collectorStatus.ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-red-500/40 bg-red-500/15 text-red-300'
                    }`}
                  >
                    {collectorStatus.ok ? (
                      <Wifi className="h-3.5 w-3.5" />
                    ) : (
                      <WifiOff className="h-3.5 w-3.5" />
                    )}
                    {collectorStatus.message}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Microservice Endpoints */}
        <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-3.5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-cyan-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Microservice Endpoints
                </h2>
                <p className="text-xs text-slate-400">
                  Target URLs used by the live checkout triggers and header health indicator
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={refreshHealth}
              disabled={checkingHealth}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`}
              />
              Check Health
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {(
              [
                { key: 'order-service', desc: 'POST /checkout' },
                { key: 'inventory-service', desc: 'GET /check-stock' },
                { key: 'payment-service', desc: 'POST /charge-card' },
              ] as const
            ).map(({ key, desc }) => (
              <div
                key={key}
                className="flex flex-col gap-2.5 rounded-lg border border-[#1e293b] bg-[#0b1120] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-[180px]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{key}</span>
                    {getHealthBadge(key)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    {desc}
                  </div>
                </div>

                <input
                  type="url"
                  value={form.serviceEndpoints[key]}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      serviceEndpoints: {
                        ...f.serviceEndpoints,
                        [key]: e.target.value,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-[#233048] bg-[#111827] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none sm:max-w-xs"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 3. SLA Thresholds & Polling */}
        <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
          <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3.5">
            <Sliders className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                SLA Thresholds &amp; Polling
              </h2>
              <p className="text-xs text-slate-400">
                Changes immediately update Metrics SLA lines, Services degraded badges, and Live polling
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Error Rate Threshold */}
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Error Rate Alert Threshold (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={form.errorRateThresholdPct}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    errorRateThresholdPct: Math.max(
                      0,
                      Math.min(100, Number(e.target.value) || 0)
                    ),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Default: 5% (triggers Degraded state)
              </p>
            </div>

            {/* Latency Warning Threshold */}
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Latency Warning Threshold (ms)
              </label>
              <input
                type="number"
                min={10}
                max={60000}
                step={50}
                value={form.latencyWarningMs}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    latencyWarningMs: Math.max(10, Number(e.target.value) || 10),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Default: 1500 ms (highlights slow traces/p99)
              </p>
            </div>

            {/* Live Refresh Interval */}
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Live Refresh Interval
              </label>
              <select
                aria-label="Live Refresh Interval"
                value={form.refreshIntervalSec}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    refreshIntervalSec: Number(e.target.value) as RefreshIntervalSec,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value={3}>Every 3 seconds</option>
                <option value={5}>Every 5 seconds (Default)</option>
                <option value={10}>Every 10 seconds</option>
                <option value={30}>Every 30 seconds</option>
                <option value={0}>Paused</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Controls Live polling across all tabs
              </p>
            </div>
          </div>
        </section>

        {/* 4. Data Management & Danger Zone */}
        <section className="rounded-xl border border-red-500/30 bg-[#111827] p-5 shadow-lg">
          <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3.5">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Data Management &amp; Danger Zone
              </h2>
              <p className="text-xs text-slate-400">
                Export offline snapshots, seed fresh demo traffic, or wipe local trace storage
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033]"
              >
                <Download className="h-3.5 w-3.5 text-blue-400" />
                Export Data (.json)
              </button>

              <button
                type="button"
                onClick={handleSeedTraffic}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Seed Sample Traffic
              </button>
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-transparent px-3.5 py-2 text-xs font-semibold text-red-400 transition hover:bg-red-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All Demo Data
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-red-500/50 bg-red-950/30 px-3 py-1.5">
                <span className="text-xs text-red-200">Wipe all local traces?</span>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded border border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </form>
    </AppShell>
  );
}

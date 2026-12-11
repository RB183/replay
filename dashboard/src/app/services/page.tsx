'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  Clock,
  LayoutGrid,
  Radio,
  RefreshCw,
  Server,
  Table as TableIcon,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ServiceDependencyGraph } from '@/components/ServiceDependencyGraph';
import { getTraces, type TraceSummary } from '@/lib/api';
import {
  computeServicesTopology,
  type ServiceHealthMetric,
} from '@/lib/services';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  SETTINGS_CHANGED_EVENT,
  type ReplaySettings,
} from '@/lib/settings';

const SERVICES_PREFS_KEY = 'project_replay_services_prefs_v1';

type ViewMode = 'cards' | 'table';
type SortKey = 'name' | 'status' | 'requestsPerMin' | 'errorRatePct' | 'avgLatencyMs';

export default function ServicesPage() {
  const router = useRouter();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
  const [loading, setLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [settings, setSettings] = useState<ReplaySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    sync();
    window.addEventListener(SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SERVICES_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        viewMode: ViewMode;
        liveMode: boolean;
      }>;
      if (parsed.viewMode === 'cards' || parsed.viewMode === 'table') {
        setViewMode(parsed.viewMode);
      }
      if (typeof parsed.liveMode === 'boolean') {
        setLiveMode(parsed.liveMode);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        SERVICES_PREFS_KEY,
        JSON.stringify({ viewMode, liveMode })
      );
    } catch {
      // Ignore storage errors
    }
  }, [viewMode, liveMode]);

  const loadTopology = useCallback(async () => {
    const result = await getTraces();
    setTraces(result.traces);
    setDataSource(result.source);
    setNowMs(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTopology();
  }, [loadTopology]);

  useEffect(() => {
    if (!liveMode || settings.refreshIntervalSec === 0) return;
    const interval = setInterval(() => {
      loadTopology();
    }, settings.refreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [liveMode, settings.refreshIntervalSec, loadTopology]);

  const { services, edges } = useMemo(
    () =>
      computeServicesTopology(traces, {
        source: dataSource,
        errorRateThresholdPct: settings.errorRateThresholdPct,
        nowMs,
      }),
    [traces, dataSource, settings.errorRateThresholdPct, nowMs]
  );

  const liveLabel =
    settings.refreshIntervalSec === 0
      ? 'Paused'
      : `Live ${settings.refreshIntervalSec}s`;

  const sortedServices = useMemo(() => {
    const copy = [...services];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name' || sortKey === 'status') {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [services, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name' || key === 'status');
    }
  };

  const handleNavigateToServiceTraces = (serviceName: string) => {
    router.push(`/?service=${encodeURIComponent(serviceName)}`);
  };

  const degradedCount = services.filter((s) => s.status === 'Degraded').length;

  return (
    <AppShell
      onDemoTriggered={() => {
        loadTopology();
      }}
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white">
                Services
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  degradedCount > 0
                    ? 'border-red-500/40 bg-red-500/10 text-red-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {degradedCount > 0
                  ? `${degradedCount} Service Degraded`
                  : 'All Services Healthy'}
              </span>
              <span
                className={`hidden rounded-full border px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex ${
                  dataSource === 'api'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                {dataSource === 'api' ? 'Connected to Query API' : 'Demo / Local Mode'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Microservice health overview and live dependency map for order-service, inventory-service, and payment-service.
            </p>
          </div>

          {/* Controls: Cards/Table Toggle + Live 5s + Refresh */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg border border-[#233048] bg-[#111827] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'cards'
                    ? 'bg-blue-600/25 text-blue-300 ring-1 ring-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-blue-600/25 text-blue-300 ring-1 ring-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" />
                Table View
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLiveMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                liveMode
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#233048] bg-[#111827] text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle 5-second auto-refresh"
            >
              <Radio className={`h-3.5 w-3.5 ${liveMode && settings.refreshIntervalSec > 0 ? 'animate-pulse' : ''}`} />
              {liveLabel}
            </button>

            <button
              type="button"
              onClick={loadTopology}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Section 1: Service Dependency Graph */}
        {loading ? (
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-12 text-center text-xs text-slate-400">
            Loading service topology...
          </div>
        ) : (
          <ServiceDependencyGraph
            services={services}
            edges={edges}
            errorThresholdPct={settings.errorRateThresholdPct}
            onSelectService={handleNavigateToServiceTraces}
          />
        )}

        {/* Section 2: Service Health Cards or Sortable Table */}
        {!loading && viewMode === 'cards' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {sortedServices.map((service) => {
              const isDegraded = service.status === 'Degraded';
              return (
                <button
                  key={service.name}
                  type="button"
                  onClick={() => handleNavigateToServiceTraces(service.name)}
                  className={`group flex flex-col justify-between rounded-xl border p-5 text-left shadow-lg transition-all hover:-translate-y-0.5 ${
                    isDegraded
                      ? 'border-red-500/40 bg-[#141522] hover:border-red-400/70 hover:bg-[#191a2a]'
                      : 'border-[#233048] bg-[#111827] hover:border-blue-500/50 hover:bg-[#151e31]'
                  }`}
                >
                  {/* Top Row: Name + Status Pill */}
                  <div className="flex w-full items-start justify-between gap-2 border-b border-[#1e293b] pb-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Server className="h-4 w-4 shrink-0 text-blue-400" />
                        <h3 className="truncate text-sm font-bold text-white">
                          {service.name}
                        </h3>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-400">
                        {service.role}
                        {service.port ? ` • :${service.port}` : ''}
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        isDegraded
                          ? 'border-red-500/40 bg-red-500/15 text-red-300'
                          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isDegraded ? 'bg-red-400 animate-pulse' : 'bg-emerald-400'
                        }`}
                      />
                      {service.status}
                    </span>
                  </div>

                  {/* Metrics Grid */}
                  <div className="mt-4 grid w-full grid-cols-3 gap-3">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Req Rate
                      </div>
                      <div className="mt-1 font-mono text-sm font-bold text-white">
                        {service.requestsPerMin}
                        <span className="ml-1 text-[10px] font-normal text-slate-400">
                          req/m
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Error Rate
                      </div>
                      <div
                        className={`mt-1 font-mono text-sm font-bold ${
                          service.errorRatePct > settings.errorRateThresholdPct
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {service.errorRatePct}%
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Avg Latency
                      </div>
                      <div
                        className={`mt-1 font-mono text-sm font-bold ${
                          service.avgLatencyMs >= 400
                            ? 'text-amber-300'
                            : 'text-cyan-300'
                        }`}
                      >
                        {service.avgLatencyMs} ms
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action Cue */}
                  <div className="mt-4 flex w-full items-center justify-between border-t border-[#1e293b] pt-3 text-xs">
                    <span className="text-[11px] text-slate-400">
                      p99: <span className="font-mono text-slate-200">{service.p99LatencyMs} ms</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-blue-400 transition-transform group-hover:translate-x-0.5">
                      View Traces
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {!loading && viewMode === 'table' && (
          <div className="overflow-hidden rounded-xl border border-[#233048] bg-[#111827] shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#233048] bg-[#0d1424] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {(
                      [
                        { key: 'name', label: 'Service' },
                        { key: 'status', label: 'Status' },
                        { key: 'requestsPerMin', label: 'Request Rate' },
                        { key: 'errorRatePct', label: 'Error Rate %' },
                        { key: 'avgLatencyMs', label: 'Avg Latency' },
                      ] as { key: SortKey; label: string }[]
                    ).map((col) => (
                      <th key={col.key} className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1.5 hover:text-white"
                        >
                          {col.label}
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b253b] text-sm">
                  {sortedServices.map((service: ServiceHealthMetric) => {
                    const isDegraded = service.status === 'Degraded';
                    return (
                      <tr
                        key={service.name}
                        onClick={() => handleNavigateToServiceTraces(service.name)}
                        className="group cursor-pointer transition-colors hover:bg-[#162033]"
                      >
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center gap-2">
                            <Server className="h-4 w-4 text-blue-400" />
                            <div>
                              <div className="text-xs font-bold text-white">
                                {service.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {service.role}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isDegraded
                                ? 'border-red-500/40 bg-red-500/15 text-red-300'
                                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isDegraded ? 'bg-red-400' : 'bg-emerald-400'
                              }`}
                            />
                            {service.status}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-slate-100">
                          <span className="inline-flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5 text-blue-400" />
                            {service.requestsPerMin} req/min
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-bold">
                          <span
                            className={
                              service.errorRatePct > settings.errorRateThresholdPct
                                ? 'rounded border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-red-300'
                                : 'text-emerald-400'
                            }
                          >
                            {service.errorRatePct}% ({service.errorCount}/
                            {service.totalRequests})
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-cyan-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            {service.avgLatencyMs} ms
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 group-hover:text-blue-300">
                            View Traces
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

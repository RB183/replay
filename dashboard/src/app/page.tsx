'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronRight,
  Clock,
  Copy,
  Filter,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { getTraces, type TraceSummary } from '@/lib/api';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  SETTINGS_CHANGED_EVENT,
  type ReplaySettings,
} from '@/lib/settings';

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? '' : 's'} ago`;
  return date.toLocaleString();
}

const EXPLORER_PREFS_KEY = 'project_replay_explorer_prefs_v1';

export default function TraceExplorerPage() {
  const router = useRouter();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | '200' | 'error'>('all');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [minDuration, setMinDuration] = useState<number>(0);
  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ReplaySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    sync();
    window.addEventListener(SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const serviceParam = urlParams.get('service');
      const searchParam = urlParams.get('search');

      const raw = window.sessionStorage.getItem(EXPLORER_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          search: string;
          statusFilter: 'all' | '200' | 'error';
          serviceFilter: string;
          minDuration: number;
          liveMode: boolean;
        }>;
        if (typeof parsed.search === 'string') setSearch(parsed.search);
        if (
          parsed.statusFilter === 'all' ||
          parsed.statusFilter === '200' ||
          parsed.statusFilter === 'error'
        ) {
          setStatusFilter(parsed.statusFilter);
        }
        if (typeof parsed.serviceFilter === 'string') setServiceFilter(parsed.serviceFilter);
        if (typeof parsed.minDuration === 'number') setMinDuration(parsed.minDuration);
        if (typeof parsed.liveMode === 'boolean') setLiveMode(parsed.liveMode);
      }

      if (serviceParam) {
        setServiceFilter(serviceParam);
      }
      if (searchParam) {
        setSearch(searchParam);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        EXPLORER_PREFS_KEY,
        JSON.stringify({ search, statusFilter, serviceFilter, minDuration, liveMode })
      );
    } catch {
      // Ignore storage errors
    }
  }, [search, statusFilter, serviceFilter, minDuration, liveMode]);

  const loadTraces = useCallback(async () => {
    const result = await getTraces({
      search,
      status: statusFilter,
      service: serviceFilter,
      minDurationMs: minDuration || undefined,
    });
    setTraces(result.traces);
    setDataSource(result.source);
    setLoading(false);
  }, [search, statusFilter, serviceFilter, minDuration]);

  useEffect(() => {
    loadTraces();
  }, [loadTraces]);

  useEffect(() => {
    if (!liveMode || settings.refreshIntervalSec === 0) return;
    const interval = setInterval(() => {
      loadTraces();
    }, settings.refreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [liveMode, settings.refreshIntervalSec, loadTraces]);

  const liveLabel =
    settings.refreshIntervalSec === 0
      ? 'Paused'
      : `Live ${settings.refreshIntervalSec}s`;

  const stats = useMemo(() => {
    const total = traces.length;
    const errors = traces.filter((t) => t.status >= 400).length;
    const avgMs =
      total > 0
        ? Math.round(traces.reduce((acc, t) => acc + t.totalDurationMs, 0) / total)
        : 0;
    return { total, errors, avgMs };
  }, [traces]);

  const handleCopyTraceId = async (
    e: React.MouseEvent,
    traceId: string
  ) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(traceId);
      setCopiedId(traceId);
      setTimeout(() => setCopiedId((prev) => (prev === traceId ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleJumpIfTraceId = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed.startsWith('tr_')) {
      router.push(`/traces/${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <AppShell
      searchQuery={search}
      onSearchChange={setSearch}
      onDemoTriggered={() => {
        loadTraces();
      }}
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Page Heading & Stats */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white">
                Trace Explorer
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  dataSource === 'api'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                {dataSource === 'api' ? 'Connected to Query API' : 'Demo / Local Mode'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Monitor distributed e-commerce requests across order-service, inventory-service, and payment-service.
            </p>
          </div>

          {/* Quick Stats */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-[#233048] bg-[#111827] px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Showing
              </div>
              <div className="font-mono text-sm font-bold text-white">
                {stats.total} traces
              </div>
            </div>
            <div className="rounded-lg border border-[#233048] bg-[#111827] px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Errors (5xx)
              </div>
              <div
                className={`font-mono text-sm font-bold ${
                  stats.errors > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {stats.errors}
              </div>
            </div>
            <div className="rounded-lg border border-[#233048] bg-[#111827] px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Avg Duration
              </div>
              <div className="font-mono text-sm font-bold text-blue-300">
                {stats.avgMs.toLocaleString()} ms
              </div>
            </div>
          </div>
        </div>

        {/* Section 1: Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md lg:flex-row lg:items-center lg:justify-between">
          <form
            onSubmit={handleJumpIfTraceId}
            className="relative flex-1 lg:max-w-sm"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Trace ID (tr_8f92a3e1bc94) or endpoint..."
              className="w-full rounded-lg border border-[#233048] bg-[#0b1120] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Filters:</span>
            </div>

            {/* Status Filter */}
            <select
              aria-label="Status Filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | '200' | 'error')
              }
              className="rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="200">200 OK (Success)</option>
              <option value="error">500 / 504 (Errors Only)</option>
            </select>

            {/* Service Filter */}
            <select
              aria-label="Service Filter"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Services</option>
              <option value="order-service">order-service</option>
              <option value="inventory-service">inventory-service</option>
              <option value="payment-service">payment-service</option>
            </select>

            {/* Duration Filter */}
            <select
              aria-label="Duration Filter"
              value={minDuration}
              onChange={(e) => setMinDuration(Number(e.target.value))}
              className="rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value={0}>Any Duration</option>
              <option value={100}>&gt; 100 ms</option>
              <option value={500}>&gt; 500 ms</option>
              <option value={1000}>&gt; 1,000 ms (Slow)</option>
            </select>

            {/* Live 5s Auto-Refresh Toggle */}
            <button
              type="button"
              onClick={() => setLiveMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                liveMode
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#233048] bg-[#0b1120] text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle 5-second auto-refresh"
            >
              <Radio className={`h-3.5 w-3.5 ${liveMode && settings.refreshIntervalSec > 0 ? 'animate-pulse' : ''}`} />
              {liveLabel}
            </button>

            {/* Manual Refresh */}
            <button
              type="button"
              onClick={loadTraces}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Section 2: Trace Explorer Table */}
        <div className="overflow-hidden rounded-xl border border-[#233048] bg-[#111827] shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#233048] bg-[#0d1424] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Endpoint</th>
                  <th className="px-5 py-3.5">Trace ID</th>
                  <th className="px-5 py-3.5">Total Time</th>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-5 py-3.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b253b] text-sm">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-slate-400"
                    >
                      Loading traces...
                    </td>
                  </tr>
                ) : traces.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-slate-400"
                    >
                      No traces match the current filters. Try clicking{' '}
                      <span className="font-semibold text-emerald-300">
                        Test Normal Checkout
                      </span>{' '}
                      or{' '}
                      <span className="font-semibold text-red-300">
                        Simulate 504 Crash
                      </span>{' '}
                      above.
                    </td>
                  </tr>
                ) : (
                  traces.map((trace) => {
                    const isError = trace.status >= 400;
                    return (
                      <tr
                        key={trace.traceId}
                        onClick={() =>
                          router.push(`/traces/${encodeURIComponent(trace.traceId)}`)
                        }
                        className="group cursor-pointer transition-colors hover:bg-[#162033]"
                      >
                        {/* 1. Status */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <StatusBadge status={trace.status} variant="compact" />
                        </td>

                        {/* 2. Endpoint */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="font-mono text-xs font-semibold text-slate-100">
                            {trace.rootEndpoint}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {trace.spans?.length || 0} spans •{' '}
                            {trace.spans?.[0]?.service || 'order-service'}
                          </div>
                        </td>

                        {/* 3. Trace ID + Copy */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="inline-flex items-center gap-2 rounded-md border border-[#233048] bg-[#0b1120] px-2.5 py-1">
                            <span className="font-mono text-xs text-blue-300">
                              {trace.traceId}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleCopyTraceId(e, trace.traceId)}
                              className="rounded p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                              title="Copy Trace ID"
                            >
                              {copiedId === trace.traceId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* 4. Total Time */}
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${
                              isError || trace.totalDurationMs >= settings.latencyWarningMs
                                ? 'text-red-400'
                                : 'text-slate-100'
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            {trace.totalDurationMs.toLocaleString()} ms
                          </span>
                        </td>

                        {/* 5. Timestamp */}
                        <td
                          className="whitespace-nowrap px-5 py-4 text-xs text-slate-400"
                          title={trace.timestamp}
                        >
                          {formatRelativeTime(trace.timestamp)}
                        </td>

                        {/* Action Arrow */}
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 opacity-80 group-hover:opacity-100">
                            Waterfall
                            <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

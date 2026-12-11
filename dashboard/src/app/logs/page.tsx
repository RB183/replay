'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Filter,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Terminal,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { getLogs, type CorrelatedLogRecord } from '@/lib/api';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  SETTINGS_CHANGED_EVENT,
  type ReplaySettings,
} from '@/lib/settings';

const LOGS_PREFS_KEY = 'project_replay_logs_prefs_v1';

type LevelFilter = 'ALL' | 'INFO' | 'WARN' | 'ERROR';

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        regex.test(part) ? (
          <mark
            key={idx}
            className="rounded bg-yellow-400/30 px-0.5 font-semibold text-yellow-200"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export default function LogsPage() {
  const router = useRouter();
  const streamEndRef = useRef<HTMLDivElement | null>(null);

  const [logs, setLogs] = useState<CorrelatedLogRecord[]>([]);
  const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [settings, setSettings] = useState<ReplaySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    sync();
    window.addEventListener(SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(LOGS_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        search: string;
        levelFilter: LevelFilter;
        serviceFilter: string;
        liveMode: boolean;
      }>;
      if (typeof parsed.search === 'string') setSearch(parsed.search);
      if (
        parsed.levelFilter === 'ALL' ||
        parsed.levelFilter === 'INFO' ||
        parsed.levelFilter === 'WARN' ||
        parsed.levelFilter === 'ERROR'
      ) {
        setLevelFilter(parsed.levelFilter);
      }
      if (typeof parsed.serviceFilter === 'string') {
        setServiceFilter(parsed.serviceFilter);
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
        LOGS_PREFS_KEY,
        JSON.stringify({ search, levelFilter, serviceFilter, liveMode })
      );
    } catch {
      // Ignore storage errors
    }
  }, [search, levelFilter, serviceFilter, liveMode]);

  const loadLogs = useCallback(async () => {
    const result = await getLogs({
      search,
      level: levelFilter,
      service: serviceFilter,
    });
    setLogs(result.logs);
    setDataSource(result.source);
    setLoading(false);
  }, [search, levelFilter, serviceFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    if (!liveMode || settings.refreshIntervalSec === 0) return;
    const interval = setInterval(() => {
      loadLogs();
    }, settings.refreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [liveMode, settings.refreshIntervalSec, loadLogs]);

  const liveLabel =
    settings.refreshIntervalSec === 0
      ? 'Paused'
      : `Live ${settings.refreshIntervalSec}s`;

  useEffect(() => {
    if (liveMode && !loading) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [logs.length, liveMode, loading]);

  const counts = useMemo(() => {
    let info = 0;
    let warn = 0;
    let error = 0;
    for (const entry of logs) {
      if (entry.level === 'ERROR') error += 1;
      else if (entry.level === 'WARN') warn += 1;
      else info += 1;
    }
    return { total: logs.length, info, warn, error };
  }, [logs]);

  const hasActiveFilters =
    search.trim() !== '' || levelFilter !== 'ALL' || serviceFilter !== 'all';

  const handleResetFilters = () => {
    setSearch('');
    setLevelFilter('ALL');
    setServiceFilter('all');
  };

  const openTrace = (traceId: string) => {
    router.push(`/traces/${encodeURIComponent(traceId)}`);
  };

  return (
    <AppShell
      onDemoTriggered={() => {
        loadLogs();
      }}
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white">
                Logs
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
              Centralized live log stream across order-service, inventory-service, and payment-service.
            </p>
          </div>

          {/* Matching Log Counters */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="rounded-lg border border-[#233048] bg-[#111827] px-3 py-1.5 font-mono text-slate-300">
              Showing <strong className="text-white">{counts.total}</strong> entries
            </span>
            <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 font-mono text-sky-300">
              INFO: {counts.info}
            </span>
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-mono text-amber-300">
              WARN: {counts.warn}
            </span>
            <span className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 font-mono text-red-300">
              ERROR: {counts.error}
            </span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md lg:flex-row lg:items-center lg:justify-between">
          {/* Keyword Search */}
          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Search logs by keyword (e.g., "Stripe", "timeout") or Trace ID...'
              className="w-full rounded-lg border border-[#233048] bg-[#0b1120] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Level Quick Toggle Pills */}
            <div className="inline-flex rounded-lg border border-[#233048] bg-[#0b1120] p-0.5">
              {(
                [
                  { value: 'ALL', label: 'All Levels', activeClass: 'bg-blue-600/25 text-blue-300 ring-1 ring-blue-500/40' },
                  { value: 'INFO', label: 'INFO', activeClass: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40' },
                  { value: 'WARN', label: 'WARN', activeClass: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40' },
                  { value: 'ERROR', label: 'ERROR', activeClass: 'bg-red-500/25 text-red-300 ring-1 ring-red-500/50' },
                ] as const
              ).map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setLevelFilter(lvl.value)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                    levelFilter === lvl.value
                      ? lvl.activeClass
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>

            {/* Service Filter */}
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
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
            </div>

            {/* Live Tail Toggle */}
            <button
              type="button"
              onClick={() => setLiveMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                liveMode
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#233048] bg-[#0b1120] text-slate-400 hover:text-slate-200'
              }`}
              title="Auto-refresh every 5s and auto-scroll to newest logs"
            >
              <Radio className={`h-3.5 w-3.5 ${liveMode && settings.refreshIntervalSec > 0 ? 'animate-pulse' : ''}`} />
              {liveLabel}
            </button>

            <button
              type="button"
              onClick={loadLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Unified Chronological Log Stream (Terminal Feed) */}
        <section className="overflow-hidden rounded-xl border border-[#233048] bg-[#111827] shadow-lg">
          {/* Terminal Window Bar */}
          <div className="flex items-center justify-between border-b border-[#1e293b] bg-[#0d1424] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Terminal className="h-4 w-4 text-emerald-400" />
              <span>Unified Log Stream</span>
              <span className="text-[11px] font-normal text-slate-400">
                • Click any Trace ID (or an ERROR row) to open its Waterfall Timeline
              </span>
            </div>
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/60" />
            </div>
          </div>

          {/* Scrollable Log Body */}
          <div className="max-h-[560px] overflow-y-auto bg-[#070b14] p-3 font-mono text-xs leading-relaxed">
            {loading ? (
              <div className="py-12 text-center text-slate-400">
                Loading correlated logs...
              </div>
            ) : logs.length === 0 ? (
              <div className="py-12 text-center text-slate-500">
                No log entries match your current filters.
              </div>
            ) : (
              <div className="space-y-1">
                {logs.map((entry) => {
                  const isError = entry.level === 'ERROR';
                  const isWarn = entry.level === 'WARN';

                  const levelBadgeClass = isError
                    ? 'border-red-500/40 bg-red-500/15 text-red-400'
                    : isWarn
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-sky-500/40 bg-sky-500/15 text-sky-300';

                  return (
                    <div
                      key={entry.id}
                      onClick={isError ? () => openTrace(entry.traceId) : undefined}
                      className={`group flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors ${
                        isError
                          ? 'cursor-pointer border-l-2 border-red-500 bg-red-950/25 hover:bg-red-950/40'
                          : 'border-l-2 border-transparent hover:bg-[#0f172a]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                        {/* Timestamp */}
                        <span className="shrink-0 text-slate-500">
                          [{entry.timestamp}]
                        </span>

                        {/* Log Level Badge */}
                        <span
                          className={`inline-flex w-16 shrink-0 items-center justify-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${levelBadgeClass}`}
                        >
                          [{entry.level}]
                        </span>

                        {/* Service Name Pill */}
                        <span className="shrink-0 rounded border border-[#233048] bg-[#111827] px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                          {entry.service}
                        </span>

                        {/* Log Message with keyword highlighting */}
                        <span
                          className={`min-w-0 break-words ${
                            isError
                              ? 'text-red-200'
                              : isWarn
                                ? 'text-amber-100'
                                : 'text-slate-200'
                          }`}
                        >
                          <HighlightedText text={entry.message} query={search} />
                        </span>
                      </div>

                      {/* Clickable Trace ID Badge */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTrace(entry.traceId);
                        }}
                        title={`Open Waterfall Timeline for ${entry.traceId}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#233048] bg-[#0b1120] px-2 py-0.5 text-[11px] font-semibold text-blue-300 transition hover:border-blue-500/60 hover:bg-blue-500/15 hover:text-blue-200"
                      >
                        <HighlightedText text={entry.traceId} query={search} />
                        <ArrowUpRight className="h-3 w-3 opacity-70 group-hover:opacity-100" />
                      </button>
                    </div>
                  );
                })}
                <div ref={streamEndRef} />
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

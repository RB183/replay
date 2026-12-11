'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Filter,
  Gauge,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MetricsCharts } from '@/components/MetricsCharts';
import { getTraces, type TraceSummary } from '@/lib/api';
import {
  computeRedMetrics,
  type ServiceFilterOption,
  type TimeRangeOption,
} from '@/lib/metrics';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  SETTINGS_CHANGED_EVENT,
  type ReplaySettings,
} from '@/lib/settings';

const METRICS_PREFS_KEY = 'project_replay_metrics_prefs_v1';

export default function MetricsPage() {
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
  const [loading, setLoading] = useState<boolean>(true);
  const [timeRange, setTimeRange] = useState<TimeRangeOption>('15m');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilterOption>('all');
  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [settings, setSettings] = useState<ReplaySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    sync();
    window.addEventListener(SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, sync);
  }, []);

  // Restore user filter preferences across tab switches
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(METRICS_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        timeRange: TimeRangeOption;
        serviceFilter: ServiceFilterOption;
        liveMode: boolean;
      }>;
      if (parsed.timeRange === '15m' || parsed.timeRange === '1h') {
        setTimeRange(parsed.timeRange);
      }
      if (
        parsed.serviceFilter === 'all' ||
        parsed.serviceFilter === 'order-service' ||
        parsed.serviceFilter === 'inventory-service' ||
        parsed.serviceFilter === 'payment-service'
      ) {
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
        METRICS_PREFS_KEY,
        JSON.stringify({ timeRange, serviceFilter, liveMode })
      );
    } catch {
      // Ignore storage errors
    }
  }, [timeRange, serviceFilter, liveMode]);

  const loadMetrics = useCallback(async () => {
    const result = await getTraces();
    setTraces(result.traces);
    setDataSource(result.source);
    setNowMs(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    if (!liveMode || settings.refreshIntervalSec === 0) return;
    const interval = setInterval(() => {
      loadMetrics();
    }, settings.refreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [liveMode, settings.refreshIntervalSec, loadMetrics]);

  const { kpis, series } = useMemo(
    () =>
      computeRedMetrics(traces, {
        source: dataSource,
        timeRange,
        service: serviceFilter,
        nowMs,
      }),
    [traces, dataSource, timeRange, serviceFilter, nowMs]
  );

  const isErrorRateHigh = kpis.errorRatePct > settings.errorRateThresholdPct;
  const isP99High = kpis.p99Ms >= settings.latencyWarningMs;
  const liveLabel =
    settings.refreshIntervalSec === 0
      ? 'Paused'
      : `Live ${settings.refreshIntervalSec}s`;

  return (
    <AppShell
      onDemoTriggered={() => {
        loadMetrics();
      }}
    >
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white">
                Metrics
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
              Aggregated RED performance metrics (Rate, Errors, Duration) across order-service, inventory-service, and payment-service.
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              <span>Scope:</span>
            </div>

            {/* Service Filter */}
            <select
              aria-label="Service Filter"
              value={serviceFilter}
              onChange={(e) =>
                setServiceFilter(e.target.value as ServiceFilterOption)
              }
              className="rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Services</option>
              <option value="order-service">order-service</option>
              <option value="inventory-service">inventory-service</option>
              <option value="payment-service">payment-service</option>
            </select>

            {/* Time Range Selector */}
            <div className="inline-flex rounded-lg border border-[#233048] bg-[#0b1120] p-0.5">
              {(
                [
                  { value: '15m', label: 'Last 15m' },
                  { value: '1h', label: 'Last 1h' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTimeRange(option.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    timeRange === option.value
                      ? 'bg-blue-600/25 text-blue-300 ring-1 ring-blue-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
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

            <button
              type="button"
              onClick={loadMetrics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#0b1120] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-500/50 hover:bg-[#162033]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* 4 Top-Level KPI Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Requests / Min */}
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Requests / Min
              </span>
              <Activity className="h-4 w-4 text-blue-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-white">
              {kpis.requestsPerMin.toFixed(1)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">
                req/min
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {kpis.totalRequests.toLocaleString()} total traces in last{' '}
              {timeRange}
            </div>
          </div>

          {/* 2. Error Rate % */}
          <div
            className={`rounded-xl border p-4 shadow-md ${
              isErrorRateHigh
                ? 'border-red-500/50 bg-red-950/25'
                : 'border-[#233048] bg-[#111827]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Error Rate %
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  isErrorRateHigh ? 'text-red-400' : 'text-emerald-400'
                }`}
              />
            </div>
            <div
              className={`mt-2 font-mono text-2xl font-bold ${
                isErrorRateHigh ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {kpis.errorRatePct.toFixed(1)}%
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {kpis.errorCount} failed (5xx) •{' '}
              <span className={isErrorRateHigh ? 'text-red-300' : 'text-slate-400'}>
                {isErrorRateHigh
                  ? `Above ${settings.errorRateThresholdPct}% SLA threshold`
                  : `Within ${settings.errorRateThresholdPct}% SLA`}
              </span>
            </div>
          </div>

          {/* 3. p50 Latency */}
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                p50 Latency (Median)
              </span>
              <Clock className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-cyan-300">
              {kpis.p50Ms.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-slate-400">ms</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              p95: {kpis.p95Ms.toLocaleString()} ms across selected scope
            </div>
          </div>

          {/* 4. p99 Latency */}
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-4 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                p99 Latency (Worst-Case)
              </span>
              <Gauge
                className={`h-4 w-4 ${
                  isP99High ? 'text-red-400' : 'text-amber-400'
                }`}
              />
            </div>
            <div
              className={`mt-2 font-mono text-2xl font-bold ${
                isP99High ? 'text-red-400' : 'text-amber-300'
              }`}
            >
              {kpis.p99Ms.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-slate-400">ms</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {isP99High
                ? `Tail latency above ${settings.latencyWarningMs}ms threshold`
                : 'Healthy tail latency'}
            </div>
          </div>
        </div>

        {/* RED Charts */}
        {loading ? (
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-12 text-center text-xs text-slate-400">
            Computing RED metrics...
          </div>
        ) : (
          <MetricsCharts
            series={series}
            timeRange={timeRange}
            errorThresholdPct={settings.errorRateThresholdPct}
          />
        )}
      </div>
    </AppShell>
  );
}

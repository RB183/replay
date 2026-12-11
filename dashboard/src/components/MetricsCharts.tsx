'use client';

import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertOctagon, Clock } from 'lucide-react';
import type { RedMetricBucket, TimeRangeOption } from '@/lib/metrics';

interface MetricsChartsProps {
  series: RedMetricBucket[];
  timeRange: TimeRangeOption;
  errorThresholdPct?: number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: RedMetricBucket;
  }>;
}

function VolumeTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-[#2d3e5e] bg-[#0b1120]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-300">
        {point.fullTimestamp}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="h-2 w-2 rounded-sm bg-emerald-500" />
            200 OK
          </span>
          <span className="font-mono font-bold text-white">{point.okCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-red-300">
            <span className="h-2 w-2 rounded-sm bg-red-500" />
            500 / 504 Errors
          </span>
          <span className="font-mono font-bold text-white">{point.errorCount}</span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-4 border-t border-[#1e293b] pt-1 text-slate-400">
          <span>Throughput</span>
          <span className="font-mono font-semibold text-blue-300">
            {point.requestsPerMin} req/min
          </span>
        </div>
      </div>
    </div>
  );
}

function LatencyTooltip({
  active,
  payload,
  visibleLines,
}: ChartTooltipProps & {
  visibleLines: { p50: boolean; p95: boolean; p99: boolean };
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-[#2d3e5e] bg-[#0b1120]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-300">
        {point.fullTimestamp}
      </div>
      <div className="space-y-1">
        {visibleLines.p50 && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              p50 (Median)
            </span>
            <span className="font-mono font-bold text-white">{point.p50} ms</span>
          </div>
        )}
        {visibleLines.p95 && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              p95
            </span>
            <span className="font-mono font-bold text-white">{point.p95} ms</span>
          </div>
        )}
        {visibleLines.p99 && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              p99 (Worst)
            </span>
            <span className="font-mono font-bold text-white">{point.p99} ms</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ErrorRateTooltip({
  active,
  payload,
  errorThresholdPct = 5,
}: ChartTooltipProps & { errorThresholdPct?: number }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="max-w-xs rounded-lg border border-[#2d3e5e] bg-[#0b1120]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-slate-300">
        {point.fullTimestamp}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Error Rate</span>
        <span
          className={`font-mono font-bold ${
            point.errorRatePct > errorThresholdPct ? 'text-red-400' : 'text-emerald-400'
          }`}
        >
          {point.errorRatePct.toFixed(1)}%
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-[11px] text-slate-400">
        <span>Failed Requests</span>
        <span className="font-mono text-slate-200">
          {point.errorCount} / {point.total}
        </span>
      </div>
      {point.topFailure ? (
        <div className="mt-2 rounded border border-red-500/40 bg-red-950/40 px-2 py-1 text-[11px] text-red-200">
          <span className="font-semibold text-red-400">Failing Dependency: </span>
          {point.topFailure}
        </div>
      ) : (
        <div className="mt-1.5 text-[11px] text-emerald-400">
          All dependencies healthy
        </div>
      )}
    </div>
  );
}

export function MetricsCharts({
  series,
  timeRange,
  errorThresholdPct = 5,
}: MetricsChartsProps) {
  const [visibleLines, setVisibleLines] = useState({
    p50: true,
    p95: true,
    p99: true,
  });

  const toggleLine = (key: 'p50' | 'p95' | 'p99') => {
    setVisibleLines((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Prevent turning off all three lines simultaneously
      if (!next.p50 && !next.p95 && !next.p99) return prev;
      return next;
    });
  };

  const bucketSubtitle =
    timeRange === '15m' ? '1-minute buckets (last 15m)' : '2-minute buckets (last 1h)';

  return (
    <div className="space-y-5">
      {/* Top Row: Rate + Duration side-by-side on large screens */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 1. Request Volume Chart (Rate) */}
        <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold tracking-wide text-white">
                  Request Volume (Rate)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                200 OK vs. 500/504 Errors • {bucketSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                200 OK
              </span>
              <span className="flex items-center gap-1.5 text-red-300">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                500 / 504
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={series}
                margin={{ top: 6, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1e293b"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }}
                  content={<VolumeTooltip />}
                />
                <Bar
                  dataKey="okCount"
                  name="200 OK"
                  stackId="requests"
                  fill="#10b981"
                  radius={[0, 0, 2, 2]}
                />
                <Bar
                  dataKey="errorCount"
                  name="500/504 Errors"
                  stackId="requests"
                  fill="#ef4444"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 2. Latency Percentiles Chart (Duration) */}
        <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold tracking-wide text-white">
                  Latency Percentiles (Duration)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Click legend pills to toggle p50 / p95 / p99 lines
              </p>
            </div>

            {/* Interactive Toggle Legend */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => toggleLine('p50')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  visibleLines.p50
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                    : 'border-[#233048] bg-[#0b1120] text-slate-500 line-through'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                p50
              </button>
              <button
                type="button"
                onClick={() => toggleLine('p95')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  visibleLines.p95
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-[#233048] bg-[#0b1120] text-slate-500 line-through'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                p95
              </button>
              <button
                type="button"
                onClick={() => toggleLine('p99')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  visibleLines.p99
                    ? 'border-red-500/40 bg-red-500/15 text-red-300'
                    : 'border-[#233048] bg-[#0b1120] text-slate-500 line-through'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-red-500" />
                p99
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={series}
                margin={{ top: 6, right: 12, left: -8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1e293b"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  unit="ms"
                />
                <Tooltip
                  content={<LatencyTooltip visibleLines={visibleLines} />}
                />
                {visibleLines.p50 && (
                  <Line
                    type="monotone"
                    dataKey="p50"
                    name="p50"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: '#22d3ee' }}
                  />
                )}
                {visibleLines.p95 && (
                  <Line
                    type="monotone"
                    dataKey="p95"
                    name="p95"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: '#f59e0b' }}
                  />
                )}
                {visibleLines.p99 && (
                  <Line
                    type="monotone"
                    dataKey="p99"
                    name="p99"
                    stroke="#ef4444"
                    strokeWidth={2.25}
                    dot={false}
                    activeDot={{ r: 4, fill: '#ef4444' }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 3. Error Rate Graph (Errors) — Full-width bottom chart */}
      <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <AlertOctagon className="h-4 w-4 text-red-400" />
              <h2 className="text-sm font-semibold tracking-wide text-white">
                Error Rate % (Failures &amp; SLA Threshold)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Hover any spike to inspect the exact timestamp, failure percentage, and failing dependency
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-red-300">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-500/80" />
              Error Rate %
            </span>
            <span className="flex items-center gap-1.5 text-amber-300">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-400" />
              {errorThresholdPct}% SLA Threshold
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="errorRateFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#1e293b"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickLine={false}
                minTickGap={20}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                unit="%"
              />
              <Tooltip content={<ErrorRateTooltip errorThresholdPct={errorThresholdPct} />} />
              <ReferenceLine
                y={errorThresholdPct}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{
                  value: `${errorThresholdPct}% SLA Alert`,
                  position: 'insideTopRight',
                  fill: '#fbbf24',
                  fontSize: 11,
                }}
              />
              <Area
                type="monotone"
                dataKey="errorRatePct"
                name="Error Rate"
                stroke="#ef4444"
                strokeWidth={2.2}
                fill="url(#errorRateFill)"
                activeDot={{ r: 5, fill: '#ef4444', stroke: '#fecaca', strokeWidth: 1.5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

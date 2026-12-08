'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { SpanInspector } from '@/components/SpanInspector';
import { StatusBadge } from '@/components/StatusBadge';
import { WaterfallTree } from '@/components/WaterfallTree';
import { getTraceById, type SpanNode, type TraceDetail } from '@/lib/api';

function collectFlatSpans(spans: SpanNode[]): SpanNode[] {
  const out: SpanNode[] = [];
  const walk = (nodes: SpanNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.children && node.children.length > 0) {
        walk(node.children);
      }
    }
  };
  walk(spans);
  return out;
}

export default function TraceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const traceId = decodeURIComponent(params.id || '');

  const [trace, setTrace] = useState<TraceDetail | null>(null);
  const [dataSource, setDataSource] = useState<'api' | 'demo'>('demo');
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedSpan, setSelectedSpan] = useState<SpanNode | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const loadTrace = useCallback(async () => {
    if (!traceId) return;
    setLoading(true);
    const result = await getTraceById(traceId);
    setTrace(result.trace);
    setDataSource(result.source);

    if (result.trace) {
      const flat = collectFlatSpans(result.trace.spans || []);
      // Default selection: deepest failing span (to highlight root cause like payment-service 504), else root span
      const failingSpans = flat.filter((s) => s.status >= 400);
      const defaultSpan =
        failingSpans.length > 0
          ? failingSpans[failingSpans.length - 1]
          : flat[0] ?? null;
      setSelectedSpan(defaultSpan);
    } else {
      setSelectedSpan(null);
    }
    setLoading(false);
  }, [traceId]);

  useEffect(() => {
    loadTrace();
  }, [loadTrace]);

  const involvedServices = useMemo(() => {
    if (!trace) return [];
    const flat = collectFlatSpans(trace.spans || []);
    return Array.from(new Set(flat.map((s) => s.service)));
  }, [trace]);

  const formattedTimestamp = useMemo(() => {
    if (!trace?.timestamp) return '—';
    const d = new Date(trace.timestamp);
    if (Number.isNaN(d.getTime())) return trace.timestamp;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [trace?.timestamp]);

  const handleCopyId = async () => {
    if (!trace) return;
    try {
      await navigator.clipboard.writeText(trace.traceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <AppShell
      onDemoTriggered={(res) => {
        router.push(`/traces/${encodeURIComponent(res.traceId)}`);
      }}
    >
      <div className="mx-auto max-w-[1440px] space-y-4">
        {/* Top Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#233048] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Trace Explorer
          </Link>

          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              dataSource === 'api'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {dataSource === 'api' ? 'Live Query API' : 'Demo / Local Trace'}
          </span>
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#233048] bg-[#111827] p-12 text-center text-sm text-slate-400">
            Loading trace waterfall for <span className="font-mono text-blue-300">{traceId}</span>...
          </div>
        ) : !trace ? (
          <div className="rounded-xl border border-red-500/40 bg-[#111827] p-12 text-center">
            <h2 className="text-base font-semibold text-red-300">Trace Not Found</h2>
            <p className="mt-2 text-xs text-slate-400">
              Could not locate trace <span className="font-mono text-slate-200">{traceId}</span>.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Return to Trace Explorer
            </Link>
          </div>
        ) : (
          /* 65% Left (Summary + Waterfall) / 35% Right (Span Inspector + Correlated Logs) */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 65% */}
            <div className="space-y-5 lg:col-span-8">
              {/* Section 3: Trace Summary Header Card */}
              <div className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1e293b] pb-4">
                  <div>
                    <h1 className="text-lg font-bold tracking-tight text-white">
                      Trace:{' '}
                      <span className="font-mono text-blue-300">
                        {trace.rootEndpoint}
                      </span>
                    </h1>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-xs text-slate-400">Trace ID:</span>
                      <span className="rounded border border-[#233048] bg-[#0b1120] px-2.5 py-0.5 font-mono text-xs text-slate-200">
                        {trace.traceId}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyId}
                        className="rounded border border-[#233048] bg-[#0b1120] p-1 text-slate-400 transition hover:text-white"
                        title="Copy Trace ID"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <StatusBadge status={trace.status} variant="detailed" />
                </div>

                {/* 4 Key Metrics */}
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <div className="text-xs text-slate-400">Total Duration:</div>
                    <div className="mt-1 font-mono text-base font-bold text-white">
                      {trace.totalDurationMs.toLocaleString()} ms
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">Status:</div>
                    <div className="mt-1 text-sm">
                      <StatusBadge status={trace.status} variant="text" />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">Timestamp:</div>
                    <div
                      className="mt-1 text-sm font-semibold text-slate-100"
                      title={trace.timestamp}
                    >
                      {formattedTimestamp}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">Services:</div>
                    <div className="mt-1 text-sm font-semibold text-slate-100">
                      {involvedServices.length} involved
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {involvedServices.join(', ')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 4: Waterfall Timeline / Trace Tree */}
              <WaterfallTree
                spans={trace.spans}
                totalDurationMs={trace.totalDurationMs}
                selectedSpanId={selectedSpan?.spanId ?? null}
                onSelectSpan={setSelectedSpan}
              />
            </div>

            {/* Right 35%: Span Inspector + Correlated Logs */}
            <div className="lg:col-span-4">
              <SpanInspector
                traceId={trace.traceId}
                selectedSpan={selectedSpan}
                allSpans={trace.spans}
                logs={trace.logs}
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

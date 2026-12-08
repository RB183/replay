'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, Clock, Layers, Terminal } from 'lucide-react';
import type { LogEntry, SpanNode } from '@/lib/api';
import { StatusBadge } from './StatusBadge';

interface SpanInspectorProps {
  traceId: string;
  selectedSpan: SpanNode | null;
  allSpans: SpanNode[];
  logs: LogEntry[];
}

function findParentSpan(
  spans: SpanNode[],
  parentSpanId: string | null
): SpanNode | null {
  if (!parentSpanId) return null;
  const stack = [...spans];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.spanId === parentSpanId) return current;
    if (current.children) {
      stack.push(...current.children);
    }
  }
  return null;
}

export function SpanInspector({
  traceId,
  selectedSpan,
  allSpans,
  logs,
}: SpanInspectorProps) {
  const parentSpan = useMemo(() => {
    if (!selectedSpan) return null;
    return findParentSpan(allSpans, selectedSpan.parentSpanId);
  }, [allSpans, selectedSpan]);

  const sortedLogs = useMemo(() => {
    return [...(logs || [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }, [logs]);

  const isError = selectedSpan ? selectedSpan.status >= 400 : false;
  const errorDetails =
    selectedSpan?.error ||
    (isError && selectedSpan
      ? `HTTP ${selectedSpan.status} Error in ${selectedSpan.service} (${selectedSpan.operation})`
      : null);

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Top Box: Span Details */}
      <div className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b border-[#1e293b] pb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-4 w-4 shrink-0 text-blue-400" />
            <h2 className="truncate text-sm font-semibold text-slate-100">
              Span Inspector
              {selectedSpan ? (
                <span className="font-normal text-slate-400">
                  {' '}
                  • {selectedSpan.service}
                </span>
              ) : null}
            </h2>
          </div>
          {selectedSpan && (
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {selectedSpan.spanId}
            </span>
          )}
        </div>

        {selectedSpan ? (
          <div className="mt-4 space-y-3 text-sm">
            <div className="grid grid-cols-3 items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Service Name</span>
              <span className="col-span-2 font-mono text-xs font-semibold text-slate-100">
                {selectedSpan.service}
              </span>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Operation</span>
              <span className="col-span-2 font-mono text-xs text-blue-300">
                {selectedSpan.operation}
              </span>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Status</span>
              <div className="col-span-2 text-xs">
                <StatusBadge status={selectedSpan.status} variant="text" />
              </div>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Duration</span>
              <span className="col-span-2 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-100">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {selectedSpan.durationMs.toLocaleString()} ms
                <span className="font-normal text-slate-400">
                  (@ +{selectedSpan.startOffsetMs} ms)
                </span>
              </span>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Parent Span</span>
              <span className="col-span-2 truncate font-mono text-xs text-slate-300">
                {parentSpan
                  ? `${parentSpan.service} (${parentSpan.operation})`
                  : 'Root Span (null)'}
              </span>
            </div>

            {/* Error Box: shown only if status >= 400 */}
            {isError && errorDetails && (
              <div className="mt-4 rounded-lg border border-red-500/50 bg-red-950/35 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Error Details
                </div>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-red-200">
                  {errorDetails}
                </pre>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-400">
            Select a span from the Waterfall Timeline to view metadata.
          </p>
        )}
      </div>

      {/* Bottom Box: Correlated Logs */}
      <div className="flex flex-1 flex-col rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="h-4 w-4 shrink-0 text-emerald-400" />
            <h2 className="truncate text-sm font-semibold text-slate-100">
              Correlated Logs
            </h2>
          </div>
          <span className="truncate rounded bg-[#090e1a] px-2 py-0.5 font-mono text-[11px] text-slate-400">
            {traceId}
          </span>
        </div>

        <div className="mt-3.5 flex-1 overflow-y-auto rounded-lg border border-[#1e293b] bg-[#070b14] p-3.5 font-mono text-xs leading-relaxed">
          {sortedLogs.length === 0 ? (
            <div className="text-slate-500">No correlated logs recorded for this trace.</div>
          ) : (
            <div className="space-y-2.5">
              {sortedLogs.map((log, index) => {
                const isHighlighted =
                  selectedSpan && log.service === selectedSpan.service;
                const levelColor =
                  log.level === 'ERROR'
                    ? 'text-red-400'
                    : log.level === 'WARN'
                      ? 'text-amber-400'
                      : 'text-sky-400';

                return (
                  <div
                    key={`${log.timestamp}-${log.service}-${index}`}
                    className={`rounded px-2 py-1 transition-colors ${
                      isHighlighted
                        ? 'bg-slate-800/70 ring-1 ring-slate-700'
                        : 'opacity-90'
                    }`}
                  >
                    <span className="text-slate-500">[{log.timestamp}]</span>{' '}
                    <span className={`font-bold ${levelColor}`}>[{log.level}]</span>{' '}
                    <span className="text-indigo-300">({log.service})</span>{' '}
                    <span
                      className={
                        log.level === 'ERROR' ? 'text-red-200' : 'text-slate-200'
                      }
                    >
                      {log.message}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

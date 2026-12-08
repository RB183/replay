'use client';

import React, { useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import type { SpanNode } from '@/lib/api';

interface WaterfallTreeProps {
  spans: SpanNode[];
  totalDurationMs: number;
  selectedSpanId: string | null;
  onSelectSpan: (span: SpanNode) => void;
}

interface FlattenedRow {
  span: SpanNode;
  depth: number;
}

function buildOrderedRows(spans: SpanNode[]): FlattenedRow[] {
  if (!spans || spans.length === 0) return [];

  // If spans already contain nested children from treeBuilder, flatten them cleanly
  const hasNestedChildren = spans.some((s) => s.children && s.children.length > 0);
  if (hasNestedChildren) {
    const rows: FlattenedRow[] = [];
    const walkNested = (nodes: SpanNode[], depth: number) => {
      const sorted = [...nodes].sort((a, b) => a.startOffsetMs - b.startOffsetMs);
      for (const node of sorted) {
        rows.push({ span: node, depth });
        if (node.children && node.children.length > 0) {
          walkNested(node.children, depth + 1);
        }
      }
    };
    walkNested(spans, 0);
    return rows;
  }

  // Otherwise build tree from flat spans using parentSpanId (Part 3 JSON contract)
  const childrenMap = new Map<string | null, SpanNode[]>();
  const spanIds = new Set(spans.map((s) => s.spanId));

  for (const span of spans) {
    const parentKey =
      span.parentSpanId && spanIds.has(span.parentSpanId) ? span.parentSpanId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(span);
    childrenMap.set(parentKey, list);
  }

  const rows: FlattenedRow[] = [];
  const visited = new Set<string>();

  const walkFlat = (parentId: string | null, depth: number) => {
    const children = (childrenMap.get(parentId) ?? []).sort(
      (a, b) => a.startOffsetMs - b.startOffsetMs
    );
    for (const child of children) {
      if (visited.has(child.spanId)) continue;
      visited.add(child.spanId);
      rows.push({ span: child, depth });
      walkFlat(child.spanId, depth + 1);
    }
  };

  walkFlat(null, 0);

  // Safety net: append any disconnected spans
  for (const span of spans) {
    if (!visited.has(span.spanId)) {
      rows.push({ span, depth: 0 });
    }
  }

  return rows;
}

export function WaterfallTree({
  spans,
  totalDurationMs,
  selectedSpanId,
  onSelectSpan,
}: WaterfallTreeProps) {
  const rows = useMemo(() => buildOrderedRows(spans), [spans]);
  const safeTotal = Math.max(totalDurationMs || 1, 1);

  const ticks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      pct: ratio * 100,
      label: `${Math.round(safeTotal * ratio).toLocaleString()} ms`,
    }));
  }, [safeTotal]);

  return (
    <div className="overflow-hidden rounded-xl border border-[#233048] bg-[#111827] shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#233048] bg-[#131d31] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-100">
            Waterfall Timeline / Trace Tree
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Click any span bar to inspect request metadata, error stack, and logs
          </p>
        </div>
        <div className="hidden items-center gap-4 text-xs text-slate-400 sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
            Healthy (200 OK)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-r from-orange-500 to-red-500" />
            Error / Timeout (5xx)
          </span>
        </div>
      </div>

      {/* Column / Timeline Ruler */}
      <div className="grid grid-cols-12 items-center border-b border-[#1e293b] bg-[#0d1424] px-5 py-2 text-[11px] font-medium text-slate-400">
        <div className="col-span-5 sm:col-span-4">Service &amp; Operation</div>
        <div className="col-span-5 sm:col-span-6 relative h-4">
          {ticks.map((tick, idx) => (
            <span
              key={tick.pct}
              style={{
                left: `${tick.pct}%`,
                transform:
                  idx === 0
                    ? 'translateX(0)'
                    : idx === ticks.length - 1
                      ? 'translateX(-100%)'
                      : 'translateX(-50%)',
              }}
              className="absolute top-0 whitespace-nowrap font-mono text-[10px] text-slate-500"
            >
              {tick.label}
            </span>
          ))}
        </div>
        <div className="col-span-2 text-right">Status</div>
      </div>

      {/* Span Rows */}
      <div className="divide-y divide-[#1b253b]">
        {rows.map(({ span, depth }) => {
          const isError = span.status >= 400;
          const isSelected = span.spanId === selectedSpanId;

          // Exact 2-line Gantt bar math from Rule 2
          const leftMarginPct = Math.min(
            Math.max((span.startOffsetMs / safeTotal) * 100, 0),
            98
          );
          const rawWidthPct = (span.durationMs / safeTotal) * 100;
          const barWidthPct = Math.min(Math.max(rawWidthPct, 1.8), 100 - leftMarginPct);
          const showInsideLabel = barWidthPct >= 18;

          return (
            <button
              key={span.spanId}
              type="button"
              onClick={() => onSelectSpan(span)}
              className={`group grid w-full grid-cols-12 items-center px-5 py-3.5 text-left transition-colors ${
                isSelected
                  ? 'bg-blue-500/15 ring-1 ring-inset ring-blue-500/50'
                  : 'hover:bg-[#162033]'
              }`}
            >
              {/* Left: Service & Tree Indentation */}
              <div className="col-span-5 sm:col-span-4 flex items-center pr-3 overflow-hidden">
                <div
                  style={{ paddingLeft: `${depth * 20}px` }}
                  className="flex min-w-0 items-center gap-2"
                >
                  {depth > 0 && (
                    <span className="h-3.5 w-3 shrink-0 rounded-bl border-b border-l border-slate-600" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-xs font-semibold ${
                          isError ? 'text-red-300' : 'text-slate-100'
                        }`}
                      >
                        {span.service}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-400">
                      {span.operation}
                    </div>
                  </div>
                </div>
              </div>

              {/* Center: Horizontal Waterfall Bar */}
              <div className="col-span-5 sm:col-span-6 relative flex h-8 items-center">
                {/* Vertical guide gridlines */}
                <div className="pointer-events-none absolute inset-0 flex justify-between opacity-25">
                  <span className="h-full w-px bg-slate-700" />
                  <span className="h-full w-px bg-slate-700" />
                  <span className="h-full w-px bg-slate-700" />
                  <span className="h-full w-px bg-slate-700" />
                  <span className="h-full w-px bg-slate-700" />
                </div>

                {/* Duration Bar */}
                <div
                  style={{
                    marginLeft: `${leftMarginPct}%`,
                    width: `${barWidthPct}%`,
                  }}
                  className={`relative flex h-6 items-center rounded transition-all ${
                    isError
                      ? 'bg-gradient-to-r from-orange-500 to-red-500 shadow-[0_0_12px_rgba(239,68,68,0.35)]'
                      : 'bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.25)]'
                  } ${isSelected ? 'ring-2 ring-white/80' : 'group-hover:brightness-110'}`}
                >
                  {showInsideLabel && (
                    <span className="ml-auto pr-2 font-mono text-[11px] font-semibold text-white drop-shadow">
                      {span.durationMs.toLocaleString()} ms
                    </span>
                  )}
                </div>

                {!showInsideLabel && (
                  <span className="ml-2 whitespace-nowrap font-mono text-[11px] font-medium text-slate-300">
                    {span.durationMs.toLocaleString()} ms
                  </span>
                )}
              </div>

              {/* Right: Status */}
              <div className="col-span-2 flex items-center justify-end pl-2">
                {isError ? (
                  <span className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-red-400">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    {span.status} ERROR
                  </span>
                ) : (
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    {span.status} OK
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

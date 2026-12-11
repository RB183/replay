'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, GitMerge } from 'lucide-react';
import type { ServiceEdgeMetric, ServiceHealthMetric } from '@/lib/services';

interface ServiceDependencyGraphProps {
  services: ServiceHealthMetric[];
  edges: ServiceEdgeMetric[];
  errorThresholdPct?: number;
  onSelectService: (serviceName: string) => void;
}

type HoveredItem =
  | { kind: 'node'; data: ServiceHealthMetric; xPct: number; yPct: number }
  | { kind: 'edge'; data: ServiceEdgeMetric; xPct: number; yPct: number }
  | null;

interface NodeCoords {
  x: number;
  y: number;
  width: number;
  height: number;
}

const NODE_LAYOUT: Record<string, NodeCoords> = {
  'order-service': { x: 60, y: 112, width: 220, height: 96 },
  'inventory-service': { x: 560, y: 34, width: 230, height: 96 },
  'payment-service': { x: 560, y: 190, width: 230, height: 96 },
};

const EDGE_LABELS: Record<string, string> = {
  'order-service->inventory-service': 'GET /check-stock',
  'order-service->payment-service': 'POST /charge-card',
};

export function ServiceDependencyGraph({
  services,
  edges,
  errorThresholdPct = 5,
  onSelectService,
}: ServiceDependencyGraphProps) {
  const [hovered, setHovered] = useState<HoveredItem>(null);

  const serviceMap = useMemo(() => {
    const map = new Map<string, ServiceHealthMetric>();
    for (const s of services) map.set(s.name, s);
    return map;
  }, [services]);

  const coreNodes = useMemo(() => {
    return ['order-service', 'inventory-service', 'payment-service']
      .map((name) => serviceMap.get(name))
      .filter((s): s is ServiceHealthMetric => Boolean(s));
  }, [serviceMap]);

  const coreEdges = useMemo(() => {
    return edges.filter(
      (e) => NODE_LAYOUT[e.source] && NODE_LAYOUT[e.target]
    );
  }, [edges]);

  return (
    <section className="rounded-xl border border-[#233048] bg-[#111827] p-5 shadow-lg">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold tracking-wide text-white">
              Service Dependency Graph
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Live call topology • Hover any node or edge for throughput &amp; error rate, or click a service to filter traces
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Healthy Link
          </span>
          <span className="flex items-center gap-1.5 text-red-300">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-red-400" />
            Degraded (&gt;{errorThresholdPct}% Errors)
          </span>
        </div>
      </div>

      {/* Responsive SVG Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[#1e293b] bg-[#090e1a] p-2 sm:p-4">
        {/* Subtle dot grid background */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(#334155 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />

        <svg
          viewBox="0 0 860 320"
          className="relative z-10 h-auto w-full select-none"
          role="img"
          aria-label="Microservice dependency topology graph"
        >
          <defs>
            <marker
              id="arrow-healthy"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#10b981" />
            </marker>
            <marker
              id="arrow-degraded"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#ef4444" />
            </marker>
            <filter id="glow-red" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Connecting Edges */}
          {coreEdges.map((edge) => {
            const src = NODE_LAYOUT[edge.source];
            const tgt = NODE_LAYOUT[edge.target];
            const startX = src.x + src.width;
            const startY = src.y + src.height / 2;
            const endX = tgt.x - 4;
            const endY = tgt.y + tgt.height / 2;
            const c1x = startX + (endX - startX) * 0.45;
            const c2x = startX + (endX - startX) * 0.55;
            const pathD = `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`;

            const midX = (startX + endX) / 2;
            const midY = (startY + endY) / 2;
            const isDegraded = edge.status === 'Degraded';
            const edgeLabel = EDGE_LABELS[edge.id] || 'HTTP';

            return (
              <g
                key={edge.id}
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    kind: 'edge',
                    data: edge,
                    xPct: (midX / 860) * 100,
                    yPct: (midY / 320) * 100,
                  })
                }
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectService(edge.target)}
              >
                {/* Wide invisible hit target for easy hovering */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={22}
                />

                {/* Visible link */}
                {isDegraded ? (
                  <>
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#ef4444"
                      strokeOpacity={0.22}
                      strokeWidth={6}
                      filter="url(#glow-red)"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={2.6}
                      strokeDasharray="8 5"
                      markerEnd="url(#arrow-degraded)"
                      className="animate-dash-flow"
                    />
                  </>
                ) : (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#10b981"
                    strokeOpacity={0.85}
                    strokeWidth={2.4}
                    markerEnd="url(#arrow-healthy)"
                  />
                )}

                {/* Edge Label Pill */}
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-68}
                    y={-13}
                    width={136}
                    height={26}
                    rx={6}
                    fill="#0f172a"
                    stroke={isDegraded ? '#ef4444' : '#233048'}
                    strokeOpacity={isDegraded ? 0.7 : 1}
                    strokeWidth={1}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={isDegraded ? '#fca5a5' : '#94a3b8'}
                    fontSize={10.5}
                    fontFamily="ui-monospace, monospace"
                    fontWeight={600}
                  >
                    {edgeLabel}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Service Nodes */}
          {coreNodes.map((service) => {
            const box = NODE_LAYOUT[service.name];
            if (!box) return null;
            const isDegraded = service.status === 'Degraded';
            const isNodeHovered =
              hovered?.kind === 'node' && hovered.data.name === service.name;

            return (
              <g
                key={service.name}
                transform={`translate(${box.x}, ${box.y})`}
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    kind: 'node',
                    data: service,
                    xPct: ((box.x + box.width / 2) / 860) * 100,
                    yPct: (box.y / 320) * 100,
                  })
                }
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectService(service.name)}
              >
                {/* Node Card */}
                <rect
                  width={box.width}
                  height={box.height}
                  rx={12}
                  fill={isNodeHovered ? '#162238' : '#111827'}
                  stroke={
                    isDegraded
                      ? '#ef4444'
                      : isNodeHovered
                        ? '#3b82f6'
                        : '#263552'
                  }
                  strokeWidth={isDegraded || isNodeHovered ? 1.8 : 1.2}
                />

                {/* Top accent bar */}
                <rect
                  x={1}
                  y={1}
                  width={box.width - 2}
                  height={4}
                  rx={2}
                  fill={isDegraded ? '#ef4444' : '#10b981'}
                  fillOpacity={0.85}
                />

                {/* Status Dot */}
                <circle
                  cx={22}
                  cy={30}
                  r={5.5}
                  fill={isDegraded ? '#ef4444' : '#10b981'}
                />
                {isDegraded && (
                  <circle
                    cx={22}
                    cy={30}
                    r={9}
                    fill="none"
                    stroke="#ef4444"
                    strokeOpacity={0.45}
                    strokeWidth={1.5}
                  />
                )}

                {/* Service Name */}
                <text
                  x={36}
                  y={34}
                  fill="#f8fafc"
                  fontSize={13.5}
                  fontWeight={700}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {service.name}
                </text>

                {/* Avg Latency */}
                <text
                  x={18}
                  y={60}
                  fill="#94a3b8"
                  fontSize={11}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  Avg Latency:
                </text>
                <text
                  x={92}
                  y={60}
                  fill={service.avgLatencyMs >= 400 ? '#fca5a5' : '#38bdf8'}
                  fontSize={11.5}
                  fontWeight={700}
                  fontFamily="ui-monospace, monospace"
                >
                  {service.avgLatencyMs.toLocaleString()} ms
                </text>

                {/* Status text + View Traces cue */}
                <text
                  x={18}
                  y={80}
                  fill={isDegraded ? '#f87171' : '#34d399'}
                  fontSize={10.5}
                  fontWeight={600}
                >
                  {service.status}
                  {isDegraded ? ` (${service.errorRatePct}% err)` : ''}
                </text>

                <text
                  x={box.width - 14}
                  y={80}
                  textAnchor="end"
                  fill={isNodeHovered ? '#60a5fa' : '#64748b'}
                  fontSize={10.5}
                  fontWeight={600}
                >
                  View Traces →
                </text>
              </g>
            );
          })}
        </svg>

        {/* Interactive Hover Tooltip */}
        {hovered && (
          <div
            style={{
              left: `${Math.min(Math.max(hovered.xPct, 16), 84)}%`,
              top: `${Math.max(hovered.yPct - 4, 6)}%`,
            }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-[#2d3e5e] bg-[#0b1120]/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur"
          >
            {hovered.kind === 'node' ? (
              <div className="min-w-[180px] space-y-1">
                <div className="flex items-center justify-between gap-3 border-b border-[#1e293b] pb-1">
                  <span className="font-semibold text-white">
                    {hovered.data.name}
                  </span>
                  <span
                    className={`font-semibold ${
                      hovered.data.status === 'Degraded'
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {hovered.data.status}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Request Rate</span>
                  <span className="font-mono font-bold text-blue-300">
                    {hovered.data.requestsPerMin} req/min
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Error Rate</span>
                  <span
                    className={`font-mono font-bold ${
                      hovered.data.errorRatePct > errorThresholdPct
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {hovered.data.errorRatePct}%
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Avg Latency</span>
                  <span className="font-mono font-semibold text-slate-200">
                    {hovered.data.avgLatencyMs} ms
                  </span>
                </div>
              </div>
            ) : (
              <div className="min-w-[200px] space-y-1">
                <div className="flex items-center gap-1.5 border-b border-[#1e293b] pb-1 font-mono text-[11px] font-semibold text-white">
                  <span>{hovered.data.source}</span>
                  <ArrowRight className="h-3 w-3 text-slate-400" />
                  <span>{hovered.data.target}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Call Rate</span>
                  <span className="font-mono font-bold text-blue-300">
                    {hovered.data.requestsPerMin} req/min
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Error Rate</span>
                  <span
                    className={`font-mono font-bold ${
                      hovered.data.errorRatePct > errorThresholdPct
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {hovered.data.errorRatePct}% ({hovered.data.errorCount}/
                    {hovered.data.totalCalls})
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Avg Hop Latency</span>
                  <span className="font-mono font-semibold text-slate-200">
                    {hovered.data.avgLatencyMs} ms
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

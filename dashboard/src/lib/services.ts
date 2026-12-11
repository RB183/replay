import { isDemoDataCleared, type SpanNode, type TraceSummary } from './api';
import { buildSeededDemoTraces } from './metrics';

export type HealthStatus = 'Healthy' | 'Degraded';

export interface ServiceHealthMetric {
  name: string;
  role: string;
  port: number | null;
  status: HealthStatus;
  totalRequests: number;
  errorCount: number;
  requestsPerMin: number;
  errorRatePct: number;
  avgLatencyMs: number;
  p99LatencyMs: number;
}

export interface ServiceEdgeMetric {
  id: string;
  source: string;
  target: string;
  status: HealthStatus;
  totalCalls: number;
  errorCount: number;
  requestsPerMin: number;
  errorRatePct: number;
  avgLatencyMs: number;
}

export interface ServicesTopologyResult {
  services: ServiceHealthMetric[];
  edges: ServiceEdgeMetric[];
}

const SERVICE_METADATA: Record<string, { role: string; port: number | null }> = {
  'order-service': {
    role: 'Checkout Orchestrator (POST /checkout)',
    port: 4001,
  },
  'inventory-service': {
    role: 'Stock Reservation (GET /check-stock)',
    port: 4002,
  },
  'payment-service': {
    role: 'Stripe Card Processor (POST /charge-card)',
    port: 4003,
  },
};

function flattenSpans(spans: SpanNode[] = []): SpanNode[] {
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

function percentile99(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(Math.max(Math.ceil(0.99 * sorted.length) - 1, 0), sorted.length - 1);
  return Math.round(sorted[idx]);
}

export function computeServicesTopology(
  traces: TraceSummary[],
  options: {
    source: 'api' | 'demo';
    errorRateThresholdPct?: number;
    nowMs?: number;
  }
): ServicesTopologyResult {
  const nowMs = options.nowMs ?? Date.now();
  const errorThreshold = options.errorRateThresholdPct ?? 5;
  const windowMinutes = 15;
  const windowCutoff = nowMs - windowMinutes * 60_000;
  const fiveMinCutoff = nowMs - 5 * 60_000;

  const combinedTraces =
    options.source === 'demo' && !isDemoDataCleared()
      ? [...traces, ...buildSeededDemoTraces(nowMs)]
      : traces;

  const recentTraces = combinedTraces.filter((t) => {
    const ts = Date.parse(t.timestamp);
    return !Number.isNaN(ts) && ts >= windowCutoff;
  });

  const serviceBuckets = new Map<
    string,
    {
      durations: number[];
      errorCount: number;
      recentFiveMinCount: number;
    }
  >();

  // Ensure the 3 core microservices always exist in the topology
  for (const coreName of ['order-service', 'inventory-service', 'payment-service']) {
    serviceBuckets.set(coreName, {
      durations: [],
      errorCount: 0,
      recentFiveMinCount: 0,
    });
  }

  const edgeBuckets = new Map<
    string,
    {
      source: string;
      target: string;
      durations: number[];
      errorCount: number;
      recentFiveMinCount: number;
    }
  >();

  // Ensure core edges always appear
  for (const [src, tgt] of [
    ['order-service', 'inventory-service'],
    ['order-service', 'payment-service'],
  ]) {
    edgeBuckets.set(`${src}->${tgt}`, {
      source: src,
      target: tgt,
      durations: [],
      errorCount: 0,
      recentFiveMinCount: 0,
    });
  }

  for (const trace of recentTraces) {
    const ts = Date.parse(trace.timestamp);
    const isRecent5m = !Number.isNaN(ts) && ts >= fiveMinCutoff;
    const flat = flattenSpans(trace.spans || []);
    const spanById = new Map<string, SpanNode>();
    for (const s of flat) {
      spanById.set(s.spanId, s);
    }

    for (const span of flat) {
      let bucket = serviceBuckets.get(span.service);
      if (!bucket) {
        bucket = { durations: [], errorCount: 0, recentFiveMinCount: 0 };
        serviceBuckets.set(span.service, bucket);
      }
      bucket.durations.push(Math.max(0, span.durationMs));
      if (span.status >= 400) bucket.errorCount += 1;
      if (isRecent5m) bucket.recentFiveMinCount += 1;

      if (span.parentSpanId) {
        const parent = spanById.get(span.parentSpanId);
        if (parent && parent.service !== span.service) {
          const edgeId = `${parent.service}->${span.service}`;
          let edge = edgeBuckets.get(edgeId);
          if (!edge) {
            edge = {
              source: parent.service,
              target: span.service,
              durations: [],
              errorCount: 0,
              recentFiveMinCount: 0,
            };
            edgeBuckets.set(edgeId, edge);
          }
          edge.durations.push(Math.max(0, span.durationMs));
          if (span.status >= 400) edge.errorCount += 1;
          if (isRecent5m) edge.recentFiveMinCount += 1;
        }
      }
    }
  }

  const services: ServiceHealthMetric[] = Array.from(serviceBuckets.entries()).map(
    ([name, bucket]) => {
      const total = bucket.durations.length;
      const errorRatePct =
        total > 0 ? Number(((bucket.errorCount / total) * 100).toFixed(1)) : 0;
      const avgLatencyMs =
        total > 0
          ? Math.round(bucket.durations.reduce((sum, d) => sum + d, 0) / total)
          : 0;
      const requestsPerMin = Number(
        (bucket.recentFiveMinCount > 0
          ? bucket.recentFiveMinCount / 5
          : total / windowMinutes
        ).toFixed(1)
      );

      const meta = SERVICE_METADATA[name] ?? {
        role: 'Microservice',
        port: null,
      };

      return {
        name,
        role: meta.role,
        port: meta.port,
        status: errorRatePct > errorThreshold ? 'Degraded' : 'Healthy',
        totalRequests: total,
        errorCount: bucket.errorCount,
        requestsPerMin,
        errorRatePct,
        avgLatencyMs,
        p99LatencyMs: percentile99(bucket.durations),
      };
    }
  );

  const edges: ServiceEdgeMetric[] = Array.from(edgeBuckets.entries()).map(
    ([id, edge]) => {
      const total = edge.durations.length;
      const errorRatePct =
        total > 0 ? Number(((edge.errorCount / total) * 100).toFixed(1)) : 0;
      const avgLatencyMs =
        total > 0
          ? Math.round(edge.durations.reduce((sum, d) => sum + d, 0) / total)
          : 0;
      const requestsPerMin = Number(
        (edge.recentFiveMinCount > 0
          ? edge.recentFiveMinCount / 5
          : total / windowMinutes
        ).toFixed(1)
      );

      return {
        id,
        source: edge.source,
        target: edge.target,
        status: errorRatePct > errorThreshold ? 'Degraded' : 'Healthy',
        totalCalls: total,
        errorCount: edge.errorCount,
        requestsPerMin,
        errorRatePct,
        avgLatencyMs,
      };
    }
  );

  return { services, edges };
}

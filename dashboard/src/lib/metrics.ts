import { isDemoDataCleared, type SpanNode, type TraceSummary } from './api';

export type TimeRangeOption = '15m' | '1h';
export type ServiceFilterOption =
  | 'all'
  | 'order-service'
  | 'inventory-service'
  | 'payment-service';

export interface RedMetricBucket {
  bucketStartMs: number;
  label: string;
  fullTimestamp: string;
  total: number;
  okCount: number;
  errorCount: number;
  requestsPerMin: number;
  errorRatePct: number;
  p50: number;
  p95: number;
  p99: number;
  topFailure: string | null;
}

export interface RedKpiSummary {
  requestsPerMin: number;
  totalRequests: number;
  errorCount: number;
  errorRatePct: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

export interface RedMetricsResult {
  kpis: RedKpiSummary;
  series: RedMetricBucket[];
}

interface Observation {
  timestampMs: number;
  durationMs: number;
  isError: boolean;
  failureLabel: string | null;
}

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

function formatFailureLabel(span: SpanNode): string {
  if (span.error && span.error.toLowerCase().includes('stripe')) {
    return `${span.service} / Stripe timeout (${span.status})`;
  }
  return `${span.service} (${span.operation}) — HTTP ${span.status}`;
}

function extractObservation(
  trace: TraceSummary,
  serviceFilter: ServiceFilterOption
): Observation | null {
  const ts = Date.parse(trace.timestamp);
  if (Number.isNaN(ts)) return null;

  const flat = flattenSpans(trace.spans || []);

  if (serviceFilter === 'all') {
    const isError = trace.status >= 400;
    let failureLabel: string | null = null;
    if (isError) {
      const failingSpans = flat.filter((s) => s.status >= 400);
      const rootCauseSpan =
        failingSpans.length > 0 ? failingSpans[failingSpans.length - 1] : null;
      failureLabel = rootCauseSpan
        ? formatFailureLabel(rootCauseSpan)
        : `order-service (${trace.rootEndpoint}) — HTTP ${trace.status}`;
    }
    return {
      timestampMs: ts,
      durationMs: Math.max(0, trace.totalDurationMs),
      isError,
      failureLabel,
    };
  }

  const matchingSpans = flat.filter((s) => s.service === serviceFilter);
  if (matchingSpans.length === 0) return null;

  // Aggregate per trace if a service had multiple spans
  const primarySpan = matchingSpans[0];
  const erroredSpan = matchingSpans.find((s) => s.status >= 400);
  const maxDuration = Math.max(...matchingSpans.map((s) => s.durationMs));

  return {
    timestampMs: ts,
    durationMs: Math.max(0, maxDuration),
    isError: Boolean(erroredSpan),
    failureLabel: erroredSpan ? formatFailureLabel(erroredSpan) : null,
  };
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sortedAsc.length) - 1;
  const clamped = Math.min(Math.max(idx, 0), sortedAsc.length - 1);
  return Math.round(sortedAsc[clamped]);
}

function formatTimeHHMM(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatTimeHHMMSS(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * Deterministic seeded baseline traces for Demo / Local Mode across the past 60 minutes
 * (excluding the current active minute so live Test/Crash clicks show up cleanly).
 */
export function buildSeededDemoTraces(nowMs: number): TraceSummary[] {
  const seeded: TraceSummary[] = [];
  const currentMinuteFloor = Math.floor(nowMs / 60_000) * 60_000;

  for (let minsAgo = 1; minsAgo < 60; minsAgo++) {
    const bucketBase = currentMinuteFloor - minsAgo * 60_000;
    // Deterministic traffic wave between 3 and 7 requests/min
    const count = 3 + ((minsAgo * 7 + 3) % 5);

    for (let j = 0; j < count; j++) {
      const idx = minsAgo * 10 + j;
      // Realistic Stripe 504 surge around 2-6m ago and a smaller blip 39-42m ago
      const isRecentSurge =
        (minsAgo >= 2 && minsAgo <= 6 && (j === 0 || (minsAgo === 3 && j === 1))) ||
        (minsAgo >= 39 && minsAgo <= 41 && j === 0);

      const invDur = 44 + ((idx * 13) % 26); // 44-69 ms
      const isSlowOk = !isRecentSurge && idx % 17 === 0;
      const payDur = isRecentSurge
        ? 1508 + ((idx * 19) % 55) // 1508-1562 ms
        : isSlowOk
          ? 240 + ((idx * 17) % 120) // occasional p95 slow healthy request
          : 105 + ((idx * 11) % 38); // 105-142 ms

      const totalDur = invDur + payDur + 14;
      const status = isRecentSurge ? 504 : 200;
      const ts = new Date(bucketBase + ((j * 11_000) % 55_000) + 2000).toISOString();

      seeded.push({
        traceId: `tr_seed_${minsAgo}_${j}`,
        rootEndpoint: 'POST /checkout',
        totalDurationMs: totalDur,
        status,
        timestamp: ts,
        spans: [
          {
            spanId: `sp_seed_${idx}_1`,
            parentSpanId: null,
            service: 'order-service',
            operation: 'POST /checkout',
            startOffsetMs: 0,
            durationMs: totalDur,
            status,
            error: null,
          },
          {
            spanId: `sp_seed_${idx}_2`,
            parentSpanId: `sp_seed_${idx}_1`,
            service: 'inventory-service',
            operation: 'GET /check-stock',
            startOffsetMs: 8,
            durationMs: invDur,
            status: 200,
            error: null,
          },
          {
            spanId: `sp_seed_${idx}_3`,
            parentSpanId: `sp_seed_${idx}_1`,
            service: 'payment-service',
            operation: 'POST /charge-card',
            startOffsetMs: 12 + invDur,
            durationMs: payDur,
            status,
            error: isRecentSurge
              ? 'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms'
              : null,
          },
        ],
        logs: [],
      });
    }
  }

  return seeded;
}

export function computeRedMetrics(
  traces: TraceSummary[],
  options: {
    source: 'api' | 'demo';
    timeRange: TimeRangeOption;
    service: ServiceFilterOption;
    nowMs?: number;
  }
): RedMetricsResult {
  const nowMs = options.nowMs ?? Date.now();
  const bucketSizeMs = options.timeRange === '15m' ? 60_000 : 2 * 60_000;
  const bucketCount = options.timeRange === '15m' ? 15 : 30;
  const bucketMinutes = bucketSizeMs / 60_000;

  // Align end bucket to the current bucket boundary so live clicks always land in the last bucket
  const currentBucketStart = Math.floor(nowMs / bucketSizeMs) * bucketSizeMs;
  const windowStartMs = currentBucketStart - (bucketCount - 1) * bucketSizeMs;
  const windowEndMs = currentBucketStart + bucketSizeMs;

  // In Demo Mode, merge live/mock traces with realistic historical seed data unless cleared
  const combinedTraces =
    options.source === 'demo' && !isDemoDataCleared()
      ? [...traces, ...buildSeededDemoTraces(nowMs)]
      : traces;

  const observations: Observation[] = [];
  for (const trace of combinedTraces) {
    const obs = extractObservation(trace, options.service);
    if (!obs) continue;
    if (obs.timestampMs >= windowStartMs && obs.timestampMs <= windowEndMs) {
      observations.push(obs);
    }
  }

  // Initialize empty buckets across the selected time window
  const buckets: {
    startMs: number;
    durations: number[];
    okCount: number;
    errorCount: number;
    failureCounts: Map<string, number>;
  }[] = Array.from({ length: bucketCount }, (_, i) => ({
    startMs: windowStartMs + i * bucketSizeMs,
    durations: [],
    okCount: 0,
    errorCount: 0,
    failureCounts: new Map(),
  }));

  for (const obs of observations) {
    const idx = Math.floor((obs.timestampMs - windowStartMs) / bucketSizeMs);
    if (idx < 0 || idx >= bucketCount) continue;
    const bucket = buckets[idx];
    bucket.durations.push(obs.durationMs);
    if (obs.isError) {
      bucket.errorCount += 1;
      if (obs.failureLabel) {
        bucket.failureCounts.set(
          obs.failureLabel,
          (bucket.failureCounts.get(obs.failureLabel) ?? 0) + 1
        );
      }
    } else {
      bucket.okCount += 1;
    }
  }

  const series: RedMetricBucket[] = buckets.map((bucket) => {
    const total = bucket.okCount + bucket.errorCount;
    const sorted = [...bucket.durations].sort((a, b) => a - b);

    let topFailure: string | null = null;
    let topFailureCount = 0;
    for (const [label, count] of bucket.failureCounts.entries()) {
      if (count > topFailureCount) {
        topFailure = label;
        topFailureCount = count;
      }
    }

    return {
      bucketStartMs: bucket.startMs,
      label: formatTimeHHMM(bucket.startMs),
      fullTimestamp: formatTimeHHMMSS(bucket.startMs),
      total,
      okCount: bucket.okCount,
      errorCount: bucket.errorCount,
      requestsPerMin: Number((total / bucketMinutes).toFixed(1)),
      errorRatePct: total > 0 ? Number(((bucket.errorCount / total) * 100).toFixed(1)) : 0,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      topFailure,
    };
  });

  // Compute global KPI summary over the active window
  const allDurations = observations.map((o) => o.durationMs).sort((a, b) => a - b);
  const totalRequests = observations.length;
  const errorCount = observations.filter((o) => o.isError).length;
  const windowMinutes = options.timeRange === '15m' ? 15 : 60;

  // Use recent 5-minute throughput if there are requests in the last 5m so live clicks visibly boost Req/Min
  const fiveMinCutoff = nowMs - 5 * 60_000;
  const recentFiveMinCount = observations.filter(
    (o) => o.timestampMs >= fiveMinCutoff
  ).length;
  const requestsPerMin = Number(
    (recentFiveMinCount > 0
      ? recentFiveMinCount / 5
      : totalRequests / windowMinutes
    ).toFixed(1)
  );

  const kpis: RedKpiSummary = {
    requestsPerMin,
    totalRequests,
    errorCount,
    errorRatePct:
      totalRequests > 0
        ? Number(((errorCount / totalRequests) * 100).toFixed(1))
        : 0,
    p50Ms: percentile(allDurations, 50),
    p95Ms: percentile(allDurations, 95),
    p99Ms: percentile(allDurations, 99),
  };

  return { kpis, series };
}

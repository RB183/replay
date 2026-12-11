export interface SpanNode {
  spanId: string;
  parentSpanId: string | null;
  service: string;
  operation: string;
  startOffsetMs: number;
  durationMs: number;
  status: number;
  error: string | null;
  children?: SpanNode[];
}

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  service: string;
  message: string;
}

export interface TraceDetail {
  traceId: string;
  rootEndpoint: string;
  totalDurationMs: number;
  status: number;
  timestamp: string;
  spans: SpanNode[];
  logs: LogEntry[];
}

export type TraceSummary = TraceDetail;

export interface TraceFilters {
  search?: string;
  status?: 'all' | '200' | 'error';
  service?: string;
  minDurationMs?: number;
}

export interface ServiceHealth {
  name: string;
  port: number;
  online: boolean;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:5000';

const ORDER_SERVICE_URL =
  process.env.NEXT_PUBLIC_ORDER_SERVICE_URL?.replace(/\/$/, '') || 'http://localhost:4001';

const INVENTORY_SERVICE_URL =
  process.env.NEXT_PUBLIC_INVENTORY_SERVICE_URL?.replace(/\/$/, '') || 'http://localhost:4002';

const PAYMENT_SERVICE_URL =
  process.env.NEXT_PUBLIC_PAYMENT_SERVICE_URL?.replace(/\/$/, '') || 'http://localhost:4003';

const LOCAL_TRACES_STORAGE_KEY = 'project_replay_demo_traces_v1';

/**
 * Exact JSON Contract reference traces (including tr_8f92a3e1bc94 from the UI spec)
 * used automatically when the backend Query API is not yet running.
 */
export const MOCK_TRACES: TraceDetail[] = [
  {
    traceId: 'tr_8f92a3e1bc94',
    rootEndpoint: 'POST /checkout',
    totalDurationMs: 1628,
    status: 504,
    timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    spans: [
      {
        spanId: 'sp_01',
        parentSpanId: null,
        service: 'order-service',
        operation: 'POST /checkout',
        startOffsetMs: 0,
        durationMs: 1628,
        status: 504,
        error: null,
      },
      {
        spanId: 'sp_02',
        parentSpanId: 'sp_01',
        service: 'inventory-service',
        operation: 'GET /check-stock',
        startOffsetMs: 10,
        durationMs: 74,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_03',
        parentSpanId: 'sp_01',
        service: 'payment-service',
        operation: 'POST /charge-card',
        startOffsetMs: 90,
        durationMs: 1530,
        status: 504,
        error: 'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms',
      },
    ],
    logs: [
      {
        timestamp: '14:32:03.412',
        level: 'INFO',
        service: 'order-service',
        message: 'Checkout started',
      },
      {
        timestamp: '14:32:03.480',
        level: 'INFO',
        service: 'inventory-service',
        message: 'Stock reserved',
      },
      {
        timestamp: '14:32:03.502',
        level: 'WARN',
        service: 'payment-service',
        message: 'Dispatching payment to external gateway Stripe',
      },
      {
        timestamp: '14:32:05.020',
        level: 'ERROR',
        service: 'payment-service',
        message: 'Stripe API timed out after 1500ms',
      },
      {
        timestamp: '14:32:05.024',
        level: 'ERROR',
        service: 'order-service',
        message: 'Checkout failed',
      },
    ],
  },
  {
    traceId: 'tr_4c19b7d02e11',
    rootEndpoint: 'POST /checkout',
    totalDurationMs: 189,
    status: 200,
    timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    spans: [
      {
        spanId: 'sp_101',
        parentSpanId: null,
        service: 'order-service',
        operation: 'POST /checkout',
        startOffsetMs: 0,
        durationMs: 189,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_102',
        parentSpanId: 'sp_101',
        service: 'inventory-service',
        operation: 'GET /check-stock',
        startOffsetMs: 8,
        durationMs: 52,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_103',
        parentSpanId: 'sp_101',
        service: 'payment-service',
        operation: 'POST /charge-card',
        startOffsetMs: 64,
        durationMs: 121,
        status: 200,
        error: null,
      },
    ],
    logs: [
      {
        timestamp: '14:29:11.104',
        level: 'INFO',
        service: 'order-service',
        message: 'Checkout started',
      },
      {
        timestamp: '14:29:11.158',
        level: 'INFO',
        service: 'inventory-service',
        message: 'Stock reserved',
      },
      {
        timestamp: '14:29:11.285',
        level: 'INFO',
        service: 'payment-service',
        message: 'Payment successful',
      },
    ],
  },
  {
    traceId: 'tr_7a03f5e891c2',
    rootEndpoint: 'POST /checkout',
    totalDurationMs: 176,
    status: 200,
    timestamp: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    spans: [
      {
        spanId: 'sp_201',
        parentSpanId: null,
        service: 'order-service',
        operation: 'POST /checkout',
        startOffsetMs: 0,
        durationMs: 176,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_202',
        parentSpanId: 'sp_201',
        service: 'inventory-service',
        operation: 'GET /check-stock',
        startOffsetMs: 6,
        durationMs: 49,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_203',
        parentSpanId: 'sp_201',
        service: 'payment-service',
        operation: 'POST /charge-card',
        startOffsetMs: 58,
        durationMs: 115,
        status: 200,
        error: null,
      },
    ],
    logs: [
      {
        timestamp: '14:22:40.012',
        level: 'INFO',
        service: 'order-service',
        message: 'Checkout started',
      },
      {
        timestamp: '14:22:40.062',
        level: 'INFO',
        service: 'inventory-service',
        message: 'Stock reserved',
      },
      {
        timestamp: '14:22:40.178',
        level: 'INFO',
        service: 'payment-service',
        message: 'Payment successful',
      },
    ],
  },
  {
    traceId: 'tr_e912c4b0a377',
    rootEndpoint: 'POST /checkout',
    totalDurationMs: 1594,
    status: 504,
    timestamp: new Date(Date.now() - 19 * 60 * 1000).toISOString(),
    spans: [
      {
        spanId: 'sp_301',
        parentSpanId: null,
        service: 'order-service',
        operation: 'POST /checkout',
        startOffsetMs: 0,
        durationMs: 1594,
        status: 504,
        error: null,
      },
      {
        spanId: 'sp_302',
        parentSpanId: 'sp_301',
        service: 'inventory-service',
        operation: 'GET /check-stock',
        startOffsetMs: 9,
        durationMs: 55,
        status: 200,
        error: null,
      },
      {
        spanId: 'sp_303',
        parentSpanId: 'sp_301',
        service: 'payment-service',
        operation: 'POST /charge-card',
        startOffsetMs: 70,
        durationMs: 1518,
        status: 504,
        error: 'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms',
      },
    ],
    logs: [
      {
        timestamp: '14:15:18.204',
        level: 'INFO',
        service: 'order-service',
        message: 'Checkout started',
      },
      {
        timestamp: '14:15:18.260',
        level: 'INFO',
        service: 'inventory-service',
        message: 'Stock reserved',
      },
      {
        timestamp: '14:15:19.782',
        level: 'ERROR',
        service: 'payment-service',
        message: 'Stripe API timed out after 1500ms',
      },
      {
        timestamp: '14:15:19.790',
        level: 'ERROR',
        service: 'order-service',
        message: 'Checkout failed',
      },
    ],
  },
];

function getLocalStoredTraces(): TraceDetail[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TRACES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalTrace(trace: TraceDetail): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getLocalStoredTraces().filter((t) => t.traceId !== trace.traceId);
    const updated = [trace, ...existing].slice(0, 25);
    window.localStorage.setItem(LOCAL_TRACES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

function getAllFallbackTraces(): TraceDetail[] {
  const local = getLocalStoredTraces();
  const seen = new Set(local.map((t) => t.traceId));
  return [...local, ...MOCK_TRACES.filter((t) => !seen.has(t.traceId))];
}

function flattenSpans(spans: SpanNode[]): SpanNode[] {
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

export function applyTraceFilters(
  traces: TraceSummary[],
  filters?: TraceFilters
): TraceSummary[] {
  if (!filters) return traces;
  return traces.filter((trace) => {
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      const flat = flattenSpans(trace.spans || []);
      const matchesTrace =
        trace.traceId.toLowerCase().includes(q) ||
        trace.rootEndpoint.toLowerCase().includes(q) ||
        String(trace.status).includes(q) ||
        flat.some(
          (s) =>
            s.service.toLowerCase().includes(q) ||
            s.operation.toLowerCase().includes(q)
        );
      if (!matchesTrace) return false;
    }

    if (filters.status === '200' && trace.status >= 400) {
      return false;
    }
    if (filters.status === 'error' && trace.status < 400) {
      return false;
    }

    if (filters.service && filters.service !== 'all') {
      const flat = flattenSpans(trace.spans || []);
      if (!flat.some((s) => s.service === filters.service)) {
        return false;
      }
    }

    if (filters.minDurationMs && trace.totalDurationMs < filters.minDurationMs) {
      return false;
    }

    return true;
  });
}

export async function getTraces(
  filters?: TraceFilters
): Promise<{ traces: TraceSummary[]; source: 'api' | 'demo' }> {
  try {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.service && filters.service !== 'all') params.set('service', filters.service);
    if (filters?.minDurationMs) params.set('minDuration', String(filters.minDurationMs));
    if (filters?.search) params.set('search', filters.search);

    const qs = params.toString();
    const url = `${API_BASE_URL}/v1/traces${qs ? `?${qs}` : ''}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Query API returned ${res.status}`);
    }

    const payload = await res.json();
    const rawList: TraceSummary[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.traces)
        ? payload.traces
        : [];

    return {
      traces: applyTraceFilters(rawList, filters),
      source: 'api',
    };
  } catch {
    const fallback = applyTraceFilters(getAllFallbackTraces(), filters);
    return { traces: fallback, source: 'demo' };
  }
}

export async function getTraceById(
  id: string
): Promise<{ trace: TraceDetail | null; source: 'api' | 'demo' }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${API_BASE_URL}/v1/traces/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Query API returned ${res.status}`);
    }

    const data = (await res.json()) as TraceDetail;
    return { trace: data, source: 'api' };
  } catch {
    const match = getAllFallbackTraces().find((t) => t.traceId === id) ?? null;
    return { trace: match, source: 'demo' };
  }
}

function formatClockTime(date: Date): string {
  return date.toISOString().slice(11, 23);
}

/**
 * Triggers a live checkout request against order-service (POST http://localhost:4001/checkout).
 * Also captures a local fallback trace snapshot so live demo clicks appear immediately
 * even before the backend Query API is started.
 */
export async function triggerDemoCheckout(simulateError: boolean): Promise<{
  traceId: string;
  status: number;
  durationMs: number;
  liveServiceReached: boolean;
}> {
  const start = performance.now();
  const startDate = new Date();
  let traceId = `tr_${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`;
  let status = simulateError ? 504 : 200;
  let errorText: string | null = simulateError
    ? 'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms'
    : null;
  let liveServiceReached = false;

  try {
    const res = await fetch(`${ORDER_SERVICE_URL}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulateError }),
    });
    liveServiceReached = true;
    status = res.status;
    const data = (await res.json().catch(() => ({}))) as {
      traceId?: string;
      error?: string;
    };
    if (data.traceId) {
      traceId = data.traceId;
    }
    const headerTraceId = res.headers.get('x-trace-id');
    if (headerTraceId) {
      traceId = headerTraceId;
    }
    if (!res.ok) {
      errorText =
        data.error ||
        'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms';
    }
  } catch {
    // If demo-services aren't running locally yet, simulate realistic delay so the button still demos cleanly
    await new Promise((resolve) => setTimeout(resolve, simulateError ? 1550 : 180));
  }

  const totalDurationMs = Math.max(Math.round(performance.now() - start), simulateError ? 1560 : 175);
  const invDuration = Math.min(54, Math.max(40, Math.round(totalDurationMs * 0.08)));
  const invOffset = 8;
  const payOffset = invOffset + invDuration + 6;
  const payDuration = Math.max(totalDurationMs - payOffset - 6, simulateError ? 1500 : 110);

  const t1 = new Date(startDate.getTime() + 4);
  const t2 = new Date(startDate.getTime() + invOffset + invDuration);
  const t3 = new Date(startDate.getTime() + payOffset + payDuration);

  const capturedTrace: TraceDetail = {
    traceId,
    rootEndpoint: 'POST /checkout',
    totalDurationMs,
    status,
    timestamp: startDate.toISOString(),
    spans: [
      {
        spanId: `sp_${traceId.slice(3, 7)}_01`,
        parentSpanId: null,
        service: 'order-service',
        operation: 'POST /checkout',
        startOffsetMs: 0,
        durationMs: totalDurationMs,
        status,
        error: null,
      },
      {
        spanId: `sp_${traceId.slice(3, 7)}_02`,
        parentSpanId: `sp_${traceId.slice(3, 7)}_01`,
        service: 'inventory-service',
        operation: 'GET /check-stock',
        startOffsetMs: invOffset,
        durationMs: invDuration,
        status: 200,
        error: null,
      },
      {
        spanId: `sp_${traceId.slice(3, 7)}_03`,
        parentSpanId: `sp_${traceId.slice(3, 7)}_01`,
        service: 'payment-service',
        operation: 'POST /charge-card',
        startOffsetMs: payOffset,
        durationMs: payDuration,
        status,
        error: errorText,
      },
    ],
    logs: [
      {
        timestamp: formatClockTime(t1),
        level: 'INFO',
        service: 'order-service',
        message: 'Checkout started',
      },
      {
        timestamp: formatClockTime(t2),
        level: 'INFO',
        service: 'inventory-service',
        message: 'Stock reserved',
      },
      ...(status >= 400
        ? [
            {
              timestamp: formatClockTime(new Date(t2.getTime() + 18)),
              level: 'WARN' as const,
              service: 'payment-service',
              message: 'Dispatching payment to external gateway Stripe',
            },
            {
              timestamp: formatClockTime(t3),
              level: 'ERROR' as const,
              service: 'payment-service',
              message: 'Stripe API timed out after 1500ms',
            },
            {
              timestamp: formatClockTime(new Date(t3.getTime() + 4)),
              level: 'ERROR' as const,
              service: 'order-service',
              message: 'Checkout failed',
            },
          ]
        : [
            {
              timestamp: formatClockTime(t3),
              level: 'INFO' as const,
              service: 'payment-service',
              message: 'Payment successful',
            },
          ]),
    ],
  };

  saveLocalTrace(capturedTrace);

  return { traceId, status, durationMs: totalDurationMs, liveServiceReached };
}

export async function checkServicesHealth(): Promise<ServiceHealth[]> {
  const targets = [
    { name: 'order-service', port: 4001, url: `${ORDER_SERVICE_URL}/health` },
    { name: 'inventory-service', port: 4002, url: `${INVENTORY_SERVICE_URL}/health` },
    { name: 'payment-service', port: 4003, url: `${PAYMENT_SERVICE_URL}/health` },
  ];

  return Promise.all(
    targets.map(async (target) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 800);
        const res = await fetch(target.url, { signal: controller.signal, cache: 'no-store' });
        clearTimeout(timer);
        return { name: target.name, port: target.port, online: res.ok };
      } catch {
        return { name: target.name, port: target.port, online: false };
      }
    })
  );
}

export interface CorrelatedLogRecord extends LogEntry {
  id: string;
  traceId: string;
  traceStatus: number;
  sortKeyMs: number;
}

export interface LogFilters {
  search?: string;
  level?: 'ALL' | 'INFO' | 'WARN' | 'ERROR';
  service?: string;
}

function buildSortKeyMs(traceIso: string, logClockTime: string, index: number): number {
  const baseMs = Date.parse(traceIso);
  if (Number.isNaN(baseMs)) return index;
  // Offset slightly by index within the same trace so intra-trace order is always preserved
  return baseMs + index;
}

export function filterLogs(
  logs: CorrelatedLogRecord[],
  filters?: LogFilters
): CorrelatedLogRecord[] {
  if (!filters) return logs;
  return logs.filter((entry) => {
    if (filters.level && filters.level !== 'ALL' && entry.level !== filters.level) {
      return false;
    }
    if (filters.service && filters.service !== 'all' && entry.service !== filters.service) {
      return false;
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      if (
        !entry.message.toLowerCase().includes(q) &&
        !entry.traceId.toLowerCase().includes(q) &&
        !entry.service.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Fetches logs from the backend PostgreSQL logs API (`GET /v1/logs`) when live,
 * and falls back to aggregating correlated logs from the existing trace/span store.
 */
export async function getLogs(
  filters?: LogFilters
): Promise<{ logs: CorrelatedLogRecord[]; source: 'api' | 'demo' }> {
  try {
    const params = new URLSearchParams();
    if (filters?.level && filters.level !== 'ALL') params.set('level', filters.level);
    if (filters?.service && filters.service !== 'all') params.set('service', filters.service);
    if (filters?.search) params.set('search', filters.search);

    const qs = params.toString();
    const url = `${API_BASE_URL}/v1/logs${qs ? `?${qs}` : ''}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Logs API returned ${res.status}`);
    }

    const payload = await res.json();
    const rawLogs: Array<LogEntry & { traceId?: string; traceStatus?: number }> = Array.isArray(
      payload
    )
      ? payload
      : Array.isArray(payload?.logs)
        ? payload.logs
        : [];

    const normalized: CorrelatedLogRecord[] = rawLogs.map((l, idx) => ({
      id: `${l.traceId || 'tr'}-${l.timestamp}-${idx}`,
      traceId: l.traceId || 'unknown',
      traceStatus: l.traceStatus ?? (l.level === 'ERROR' ? 504 : 200),
      timestamp: l.timestamp,
      level: l.level,
      service: l.service,
      message: l.message,
      sortKeyMs: idx,
    }));

    return { logs: filterLogs(normalized, filters), source: 'api' };
  } catch {
    const traces = getAllFallbackTraces();
    const aggregated: CorrelatedLogRecord[] = [];

    for (const trace of traces) {
      (trace.logs || []).forEach((log, idx) => {
        aggregated.push({
          ...log,
          id: `${trace.traceId}-${log.service}-${idx}`,
          traceId: trace.traceId,
          traceStatus: trace.status,
          sortKeyMs: buildSortKeyMs(trace.timestamp, log.timestamp, idx),
        });
      });
    }

    // Chronological order (oldest -> newest so terminal tail reads naturally)
    aggregated.sort((a, b) => a.sortKeyMs - b.sortKeyMs);

    return {
      logs: filterLogs(aggregated, filters),
      source: 'demo',
    };
  }
}

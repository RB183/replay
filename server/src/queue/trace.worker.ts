import { Worker, type Job } from 'bullmq';
import { prisma } from '../config/db';
import { createRedisConnection } from '../config/redis';
import { TRACE_QUEUE_NAME, type SpanPayload, type TelemetryBatchPayload } from './trace.queue';

interface PlaceholderTraceSeed {
  id: string;
  rootEndpoint: string;
  status: number;
  totalDurationMs: number;
  startedAt: bigint;
}

function buildPlaceholderTraces(payload: TelemetryBatchPayload): PlaceholderTraceSeed[] {
  const seeds = new Map<string, PlaceholderTraceSeed>();

  for (const span of payload.spans) {
    const existing = seeds.get(span.traceId);
    const spanStart = BigInt(span.startTime);

    if (!existing || spanStart < existing.startedAt || span.parentSpanId === null) {
      seeds.set(span.traceId, {
        id: span.traceId,
        rootEndpoint:
          span.parentSpanId === null
            ? span.operation
            : existing?.rootEndpoint ?? span.operation,
        status:
          span.parentSpanId === null
            ? span.status
            : existing?.status ?? span.status,
        totalDurationMs:
          span.parentSpanId === null
            ? span.durationMs
            : existing?.totalDurationMs ?? span.durationMs,
        startedAt:
          span.parentSpanId === null
            ? spanStart
            : existing && existing.startedAt < spanStart
              ? existing.startedAt
              : spanStart,
      });
    }
  }

  for (const log of payload.logs) {
    if (!seeds.has(log.traceId)) {
      const logTimeMs = BigInt(Date.parse(log.timestamp) || Date.now());
      seeds.set(log.traceId, {
        id: log.traceId,
        rootEndpoint: `${log.service} (pending)`,
        status: log.level === 'ERROR' ? 500 : 200,
        totalDurationMs: 0,
        startedAt: logTimeMs,
      });
    }
  }

  return Array.from(seeds.values());
}

export async function processTelemetryBatch(payload: TelemetryBatchPayload): Promise<void> {
  const { spans, logs } = payload;

  if (spans.length === 0 && logs.length === 0) {
    return;
  }

  const placeholderTraces = buildPlaceholderTraces(payload);
  const rootSpans: SpanPayload[] = spans.filter((span) => span.parentSpanId === null);

  await prisma.$transaction(async (tx) => {
    // Ensure parent Trace rows exist before bulk-inserting child spans/logs (handles out-of-order arrival).
    if (placeholderTraces.length > 0) {
      await tx.trace.createMany({
        data: placeholderTraces,
        skipDuplicates: true,
      });
    }

    // Roll up authoritative root span metrics whenever a root span arrives.
    for (const rootSpan of rootSpans) {
      await tx.trace.upsert({
        where: { id: rootSpan.traceId },
        create: {
          id: rootSpan.traceId,
          rootEndpoint: rootSpan.operation,
          status: rootSpan.status,
          totalDurationMs: rootSpan.durationMs,
          startedAt: BigInt(rootSpan.startTime),
        },
        update: {
          rootEndpoint: rootSpan.operation,
          status: rootSpan.status,
          totalDurationMs: rootSpan.durationMs,
          startedAt: BigInt(rootSpan.startTime),
        },
      });
    }

    if (spans.length > 0) {
      await tx.span.createMany({
        data: spans.map((span) => ({
          id: span.id,
          traceId: span.traceId,
          parentSpanId: span.parentSpanId,
          service: span.service,
          operation: span.operation,
          startTime: BigInt(span.startTime),
          durationMs: span.durationMs,
          status: span.status,
          error: span.error,
        })),
        skipDuplicates: true,
      });
    }

    if (logs.length > 0) {
      await tx.log.createMany({
        data: logs.map((log) => ({
          traceId: log.traceId,
          service: log.service,
          level: log.level,
          message: log.message,
          timestamp: new Date(log.timestamp),
        })),
      });
    }
  });
}

export function startTraceWorker(): Worker<TelemetryBatchPayload> {
  const workerConnection = createRedisConnection();

  const worker = new Worker<TelemetryBatchPayload>(
    TRACE_QUEUE_NAME,
    async (job: Job<TelemetryBatchPayload>) => {
      await processTelemetryBatch(job.data);
    },
    {
      connection: workerConnection,
      concurrency: 10,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[TraceWorker] Job ${job?.id ?? 'unknown'} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[TraceWorker] Worker error:', err.message);
  });

  return worker;
}

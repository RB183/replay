import { Queue } from 'bullmq';
import { createRedisConnection } from '../config/redis';

export interface SpanPayload {
  id: string;
  traceId: string;
  parentSpanId: string | null;
  service: string;
  operation: string;
  startTime: number;
  durationMs: number;
  status: number;
  error: string | null;
}

export interface LogPayload {
  traceId: string;
  service: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  timestamp: string;
}

export interface TelemetryBatchPayload {
  serviceName?: string;
  spans: SpanPayload[];
  logs: LogPayload[];
}

export const TRACE_QUEUE_NAME = 'replay-telemetry';

export const traceQueueConnection = createRedisConnection();

export const traceQueue = new Queue<TelemetryBatchPayload>(TRACE_QUEUE_NAME, {
  connection: traceQueueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: {
      count: 1000,
    },
    removeOnFail: {
      count: 5000,
    },
  },
});

export async function enqueueTelemetryBatch(payload: TelemetryBatchPayload): Promise<void> {
  await traceQueue.add('ingest-batch', payload);
}

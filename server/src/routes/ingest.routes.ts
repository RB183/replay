import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { enqueueTelemetryBatch } from '../queue/trace.queue';

const startTimeSchema = z
  .union([z.number().int().nonnegative(), z.string().min(1)])
  .transform((val) => {
    if (typeof val === 'number') {
      return val;
    }
    const parsedMs = Date.parse(val);
    if (Number.isNaN(parsedMs) || parsedMs < 0) {
      throw new Error('Invalid span startTime');
    }
    return parsedMs;
  });

const spanInputSchema = z
  .object({
    id: z.string().min(1).optional(),
    spanId: z.string().min(1).optional(),
    traceId: z.string().min(1),
    parentSpanId: z.string().min(1).nullable().optional().default(null),
    service: z.string().min(1),
    operation: z.string().min(1),
    startTime: startTimeSchema,
    durationMs: z.number().int().nonnegative(),
    status: z.number().int().min(100).max(599),
    error: z.string().nullable().optional().default(null),
  })
  .transform((span, ctx) => {
    const resolvedId = span.id ?? span.spanId;
    if (!resolvedId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Span id or spanId is required',
        path: ['id'],
      });
      return z.NEVER;
    }
    return {
      id: resolvedId,
      traceId: span.traceId,
      parentSpanId: span.parentSpanId,
      service: span.service,
      operation: span.operation,
      startTime: span.startTime,
      durationMs: span.durationMs,
      status: span.status,
      error: span.error,
    };
  });

const timestampSchema = z
  .union([z.string().min(1), z.number().int().nonnegative()])
  .transform((val) => {
    if (typeof val === 'string' && /^\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/.test(val.trim())) {
      const todayPrefix = new Date().toISOString().slice(0, 11);
      return `${todayPrefix}${val.trim()}Z`;
    }
    const date = typeof val === 'number' ? new Date(val) : new Date(val);
    if (Number.isNaN(date.getTime())) {
      throw new Error('Invalid log timestamp');
    }
    return date.toISOString();
  });

const logSchema = z.object({
  traceId: z.string().min(1),
  service: z.string().min(1),
  level: z
    .string()
    .transform((val) => val.toUpperCase())
    .pipe(z.enum(['INFO', 'WARN', 'ERROR'])),
  message: z.string(),
  timestamp: timestampSchema.optional().default(() => new Date().toISOString()),
});

const telemetryBatchSchema = z
  .object({
    serviceName: z.string().min(1).optional(),
    spans: z.array(spanInputSchema).default([]),
    logs: z.array(logSchema).default([]),
  })
  .refine((data) => data.spans.length > 0 || data.logs.length > 0, {
    message: 'Batch must contain at least one span or log entry',
  });

export const ingestRouter = Router();

ingestRouter.post('/v1/traces', async (req: Request, res: Response) => {
  const parsed = telemetryBatchSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid telemetry payload',
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    await enqueueTelemetryBatch(parsed.data);
    res.status(202).json({
      status: 'queued',
    });
  } catch (err) {
    console.error('[IngestRoute] Failed to enqueue telemetry batch:', err);
    res.status(503).json({
      error: 'Telemetry queue temporarily unavailable',
    });
  }
});

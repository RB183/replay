import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  formatErrorValue,
  getTraceContext,
  recordContextError,
  runWithTraceContext,
} from './context.js';
import { attachSpanTracker } from './span.js';
import { transport } from './transport.js';

export const TRACE_ID_HEADER = 'x-trace-id';
export const PARENT_SPAN_ID_HEADER = 'x-parent-span-id';
export const INTERNAL_REPLAY_HEADER = 'x-replay-internal';

export interface ReplayHeaders {
  'x-trace-id': string;
  'x-parent-span-id': string;
}

declare global {
  namespace Express {
    interface Request {
      replayHeaders?: ReplayHeaders;
    }
  }
}

export interface SdkRuntimeConfig {
  serviceName: string;
  collectorUrl: string;
  flushIntervalMs: number;
  timeoutMs: number;
  sampleRate: number;
  consoleOutput: boolean;
}

let runtimeConfig: SdkRuntimeConfig | null = null;

export function setRuntimeConfig(config: SdkRuntimeConfig): void {
  runtimeConfig = config;
}

export function getRuntimeConfig(): SdkRuntimeConfig | null {
  return runtimeConfig;
}

function readHeader(
  headers: Request['headers'],
  name: string
): string | undefined {
  const value = headers[name];
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  if (Array.isArray(value) && value.length > 0 && value[0].trim() !== '') {
    return value[0].trim();
  }
  return undefined;
}

export function generateTraceId(): string {
  return `tr_${randomUUID()}`;
}

export function generateSpanId(): string {
  return `sp_${randomUUID()}`;
}

export function extractIncomingContext(headers: Request['headers']): {
  traceId: string;
  parentSpanId: string | null;
  hasIncomingTrace: boolean;
} {
  const incomingTraceId = readHeader(headers, TRACE_ID_HEADER);
  const incomingParentSpanId = readHeader(headers, PARENT_SPAN_ID_HEADER);

  if (incomingTraceId) {
    return {
      traceId: incomingTraceId,
      parentSpanId: incomingParentSpanId ?? null,
      hasIncomingTrace: true,
    };
  }

  return {
    traceId: generateTraceId(),
    parentSpanId: null,
    hasIncomingTrace: false,
  };
}

export function buildReplayHeaders(traceId: string, spanId: string): ReplayHeaders {
  return {
    'x-trace-id': traceId,
    'x-parent-span-id': spanId,
  };
}

/**
 * Returns propagation headers for the active AsyncLocalStorage trace context,
 * useful when making downstream fetch/HTTP calls outside direct Express req access.
 */
export function getTraceHeaders(): ReplayHeaders | Record<string, never> {
  const ctx = getTraceContext();
  if (!ctx) {
    return {};
  }
  return buildReplayHeaders(ctx.traceId, ctx.spanId);
}

function shouldIgnoreRequest(req: Request, collectorPath: string): boolean {
  if (readHeader(req.headers, INTERNAL_REPLAY_HEADER) === 'true') {
    return true;
  }

  const requestPath = (req.originalUrl || req.url || '').split('?')[0];
  return requestPath === collectorPath || requestPath.startsWith(`${collectorPath}/`);
}

export function replayMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!runtimeConfig) {
    next();
    return;
  }

  const collectorPath = transport.getCollectorPath();
  if (shouldIgnoreRequest(req, collectorPath)) {
    next();
    return;
  }

  const { traceId, parentSpanId, hasIncomingTrace } = extractIncomingContext(req.headers);

  // Always preserve upstream traces; apply sampling only on new root requests.
  if (!hasIncomingTrace && runtimeConfig.sampleRate < 1) {
    if (Math.random() > runtimeConfig.sampleRate) {
      next();
      return;
    }
  }

  const spanId = generateSpanId();
  req.replayHeaders = buildReplayHeaders(traceId, spanId);

  const tracker = attachSpanTracker(req, res, {
    traceId,
    spanId,
    parentSpanId,
    serviceName: runtimeConfig.serviceName,
  });

  runWithTraceContext(
    { traceId, spanId },
    () => {
      next();
    },
    tracker.setError
  );
}

export function replayErrorMiddleware(
  err: unknown,
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  recordContextError(err);
  next(err);
}

export function captureError(err: unknown): void {
  recordContextError(err);
}

export { formatErrorValue };

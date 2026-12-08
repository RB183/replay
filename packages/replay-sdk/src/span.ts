import type { Request, Response } from 'express';
import { transport } from './transport';

export interface SpanTrackingOptions {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  serviceName: string;
}

export interface ActiveSpanController {
  setError: (errorText: string) => void;
}

function resolveOperation(req: Request): string {
  const routePath =
    typeof req.route?.path === 'string'
      ? `${req.baseUrl || ''}${req.route.path}`
      : (req.originalUrl || req.url || '/').split('?')[0];

  return `${req.method.toUpperCase()} ${routePath || '/'}`;
}

export function attachSpanTracker(
  req: Request,
  res: Response,
  options: SpanTrackingOptions
): ActiveSpanController {
  const startTime = Date.now();
  const startHr = process.hrtime.bigint();
  let capturedError: string | null = null;
  let recorded = false;

  const finalize = (aborted: boolean): void => {
    if (recorded) {
      return;
    }
    recorded = true;

    const elapsedNs = process.hrtime.bigint() - startHr;
    const durationMs = Math.max(0, Math.round(Number(elapsedNs) / 1_000_000));
    const status = aborted && !res.headersSent ? 499 : res.statusCode;

    transport.addSpan({
      id: options.spanId,
      traceId: options.traceId,
      parentSpanId: options.parentSpanId,
      service: options.serviceName,
      operation: resolveOperation(req),
      startTime,
      durationMs,
      status,
      error: capturedError,
    });
  };

  res.on('finish', () => {
    finalize(false);
  });

  res.on('close', () => {
    if (!res.writableEnded) {
      finalize(true);
    }
  });

  return {
    setError: (errorText: string) => {
      if (!capturedError) {
        capturedError = errorText;
      }
    },
  };
}

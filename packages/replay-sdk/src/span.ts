import type { Request, Response } from 'express';
import { transport } from './transport.js';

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
  const pathPart = `${req.baseUrl || ''}${req.path || '/'}` || '/';
  return `${req.method.toUpperCase()} ${pathPart}`;
}

export function attachSpanTracker(
  req: Request,
  res: Response,
  options: SpanTrackingOptions
): ActiveSpanController {
  const startTime = Date.now();
  const startPerf = performance.now();
  let capturedError: string | null = null;
  let recorded = false;

  const finalize = (aborted: boolean): void => {
    if (recorded) {
      return;
    }
    recorded = true;

    const durationMs = Math.max(0, Math.round(performance.now() - startPerf));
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

            import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export interface ReplayLogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  service: string;
  message: string;
}

declare global {
  namespace Express {
    interface Request {
      traceId: string;
      spanId: string;
      parentSpanId: string | null;
      replayHeaders: Record<string, string>;
      replayLog: (level: 'INFO' | 'WARN' | 'ERROR', message: string) => void;
      replayError?: string | null;
    }
  }
}

function formatClockTime(date: Date): string {
  return date.toISOString().slice(11, 23);
}

/**
 * Lightweight replayMiddleware adapter compatible with Project Replay's SDK contract.
 * Replace this import with `@project-replay/sdk` once the shared SDK package is linked.
 */
export function replayMiddleware(serviceName: string) {
  const ingestUrl = process.env.REPLAY_INGEST_URL;

  return (req: Request, res: Response, next: NextFunction) => {
    const incomingTraceId = req.header('x-trace-id');
    const incomingParentSpanId = req.header('x-span-id') || req.header('x-parent-span-id') || null;

    const traceId = incomingTraceId || `tr_${crypto.randomBytes(6).toString('hex')}`;
    const spanId = `sp_${crypto.randomBytes(4).toString('hex')}`;
    const startTime = Date.now();
    const logs: ReplayLogEntry[] = [];

    req.traceId = traceId;
    req.spanId = spanId;
    req.parentSpanId = incomingParentSpanId;
    req.replayHeaders = {
      'x-trace-id': traceId,
      'x-span-id': spanId,
      'x-parent-span-id': spanId,
    };

    req.replayLog = (level, message) => {
      const entry: ReplayLogEntry = {
        timestamp: formatClockTime(new Date()),
        level,
        service: serviceName,
        message,
      };
      logs.push(entry);
      const prefix = `[${entry.timestamp}] [${level}] [${serviceName}] [${traceId}]`;
      if (level === 'ERROR') {
        console.error(`${prefix} ${message}`);
      } else {
        console.log(`${prefix} ${message}`);
      }
    };

    res.setHeader('x-trace-id', traceId);

    res.on('finish', () => {
      if (!ingestUrl) return;
      const durationMs = Date.now() - startTime;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 500);

      fetch(ingestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          spans: [
            {
              traceId,
              spanId,
              parentSpanId: incomingParentSpanId,
              service: serviceName,
              operation: `${req.method} ${req.path}`,
              startTime: new Date(startTime).toISOString(),
              durationMs,
              status: res.statusCode,
              error: req.replayError ?? null,
            },
          ],
          logs: logs.map((log) => ({ ...log, traceId })),
        }),
      })
        .catch(() => {
          // Fail-safe non-blocking transport: never impact the host service
        })
        .finally(() => clearTimeout(timeout));
    });

    next();
  };
}

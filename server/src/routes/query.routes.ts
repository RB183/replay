import { Router, type Request, type Response } from 'express';
import { type Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { buildSpanTree } from '../services/treeBuilder';

export const queryRouter = Router();

function formatLogTime(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(11, 23);
  }
  return timestamp;
}

queryRouter.get('/v1/traces', async (req: Request, res: Response) => {
  try {
    const { status, service, search, minDuration } = req.query;
    const where: Prisma.TraceWhereInput = {};
    const andConditions: Prisma.TraceWhereInput[] = [];

    if (typeof status === 'string' && status.trim() !== '') {
      const trimmedStatus = status.trim().toLowerCase();
      if (trimmedStatus === 'error') {
        andConditions.push({
          status: {
            gte: 400,
          },
        });
      } else if (trimmedStatus === 'all') {
        // No status filter when 'all' is passed
      } else if (/^[1-5]xx$/.test(trimmedStatus)) {
        const hundreds = Number(trimmedStatus[0]) * 100;
        andConditions.push({
          status: {
            gte: hundreds,
            lt: hundreds + 100,
          },
        });
      } else {
        const parsedStatus = Number(trimmedStatus);
        if (!Number.isInteger(parsedStatus) || parsedStatus < 100 || parsedStatus > 599) {
          res.status(400).json({ error: 'Invalid status query parameter' });
          return;
        }
        andConditions.push({ status: parsedStatus });
      }
    }

    if (typeof minDuration === 'string' && minDuration.trim() !== '') {
      const parsedMinDuration = Number(minDuration.trim());
      if (Number.isFinite(parsedMinDuration) && parsedMinDuration >= 0) {
        andConditions.push({
          totalDurationMs: {
            gte: Math.floor(parsedMinDuration),
          },
        });
      }
    }

    if (typeof service === 'string' && service.trim() !== '') {
      const serviceFilter = service.trim();
      andConditions.push({
        spans: {
          some: {
            service: {
              equals: serviceFilter,
              mode: 'insensitive',
            },
          },
        },
      });
    }

    if (typeof search === 'string' && search.trim() !== '') {
      const searchFilter = search.trim();
      andConditions.push({
        OR: [
          { id: { contains: searchFilter, mode: 'insensitive' } },
          { rootEndpoint: { contains: searchFilter, mode: 'insensitive' } },
          {
            spans: {
              some: {
                OR: [
                  { service: { contains: searchFilter, mode: 'insensitive' } },
                  { operation: { contains: searchFilter, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const traces = await prisma.trace.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take: 50,
      include: {
        spans: {
          orderBy: { startTime: 'asc' },
        },
        logs: {
          orderBy: { timestamp: 'asc' },
        },
        _count: {
          select: {
            spans: true,
          },
        },
      },
    });

    const formatted = traces.map((trace) => {
      const { roots } = buildSpanTree(trace.spans, trace.startedAt);
      return {
        traceId: trace.id,
        rootEndpoint: trace.rootEndpoint,
        status: trace.status,
        totalDurationMs: trace.totalDurationMs,
        timestamp: new Date(Number(trace.startedAt)).toISOString(),
        services: Array.from(new Set(trace.spans.map((s) => s.service))),
        spanCount: trace._count.spans,
        spans: roots,
        logs: trace.logs.map((log) => ({
          timestamp: formatLogTime(log.timestamp),
          level: log.level,
          service: log.service,
          message: log.message,
        })),
      };
    });

    res.json({
      traces: formatted,
      count: formatted.length,
    });
  } catch (err) {
    console.error('[QueryRoute] Failed to list traces:', err);
    res.status(500).json({ error: 'Failed to fetch traces' });
  }
});

queryRouter.get('/v1/traces/:id', async (req: Request, res: Response) => {
  try {
    const rawId = req.params.id;
    const traceId = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!traceId) {
      res.status(400).json({ error: 'Trace id is required' });
      return;
    }

    const trace = await prisma.trace.findUnique({
      where: { id: traceId },
      include: {
        spans: {
          orderBy: { startTime: 'asc' },
        },
        logs: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    if (!trace) {
      res.status(404).json({ error: `Trace '${traceId}' not found` });
      return;
    }

    const { roots, flatSpans } = buildSpanTree(trace.spans, trace.startedAt);

    res.json({
      traceId: trace.id,
      rootEndpoint: trace.rootEndpoint,
      totalDurationMs: trace.totalDurationMs,
      status: trace.status,
      timestamp: new Date(Number(trace.startedAt)).toISOString(),
      spans: roots,
      flatSpans,
      logs: trace.logs.map((log) => ({
        timestamp: formatLogTime(log.timestamp),
        level: log.level,
        service: log.service,
        message: log.message,
      })),
    });
  } catch (err) {
    console.error('[QueryRoute] Failed to fetch trace detail:', err);
    res.status(500).json({ error: 'Failed to fetch trace details' });
  }
});

import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import cors from 'cors';
import express from 'express';
import { prisma } from './config/db';
import { redis } from './config/redis';
import { traceQueue, traceQueueConnection } from './queue/trace.queue';
import { startTraceWorker } from './queue/trace.worker';
import { ingestRouter } from './routes/ingest.routes';
import { queryRouter } from './routes/query.routes';

const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

const app = express();

app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'replay-server' });
});

app.use(ingestRouter);
app.use(queryRouter);

const worker = startTraceWorker();

const server = app.listen(PORT, () => {
  console.log(`[ReplayServer] Listening on http://localhost:${PORT}`);
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`[ReplayServer] Received ${signal}, shutting down gracefully...`);

  server.close(async () => {
    try {
      await worker.close();
      await traceQueue.close();
      await traceQueueConnection.quit();
      await redis.quit();
      await prisma.$disconnect();
      process.exit(0);
    } catch (err) {
      console.error('[ReplayServer] Error during shutdown:', err);
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

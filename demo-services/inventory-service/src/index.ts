import cors from 'cors';
import express from 'express';
import { replayMiddleware } from './replay';

const app = express();
const PORT = Number(process.env.PORT) || 4002;

app.use(cors());
app.use(express.json());
app.use(replayMiddleware('inventory-service'));

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'inventory-service', port: PORT });
});

app.get('/check-stock', async (req, res) => {
  // Simulate a fast 50ms database lookup
  await delay(50);

  req.replayLog('INFO', 'Stock reserved');

  return res.status(200).json({
    inStock: true,
    sku: 'SKU_9081',
    qty: 1,
    traceId: req.traceId,
  });
});

app.listen(PORT, () => {
  console.log(`[inventory-service] Listening on http://localhost:${PORT}`);
});

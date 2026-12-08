import cors from 'cors';
import express from 'express';
import { replayMiddleware } from './replay';

const app = express();
const PORT = Number(process.env.PORT) || 4001;
const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://localhost:4002';
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || 'http://localhost:4003';

app.use(cors());
app.use(express.json());
app.use(replayMiddleware('order-service'));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'order-service', port: PORT });
});

app.post('/checkout', async (req, res) => {
  const simulateError = Boolean(req.body?.simulateError);
  const itemSku = typeof req.body?.itemSku === 'string' ? req.body.itemSku : 'SKU_9081';
  const amount = typeof req.body?.amount === 'number' ? req.body.amount : 49.99;

  req.replayLog('INFO', 'Checkout started');

  try {
    // Step 1: Check stock with inventory-service (GET /check-stock)
    const inventoryResponse = await fetch(`${INVENTORY_SERVICE_URL}/check-stock`, {
      method: 'GET',
      headers: {
        ...req.replayHeaders,
      },
    });

    if (!inventoryResponse.ok) {
      throw new Error(`Inventory service responded with ${inventoryResponse.status}`);
    }
    const inventoryData = await inventoryResponse.json();

    // Step 2: Charge card via payment-service (POST /charge-card)
    const paymentResponse = await fetch(`${PAYMENT_SERVICE_URL}/charge-card`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...req.replayHeaders,
      },
      body: JSON.stringify({
        simulateError,
        itemSku,
        amount,
      }),
    });

    const paymentData = (await paymentResponse.json().catch(() => ({}))) as {
      error?: string;
      [key: string]: unknown;
    };

    if (!paymentResponse.ok) {
      const errorMessage =
        paymentData.error ||
        `HTTP ${paymentResponse.status} Gateway Timeout: Payment service failed`;
      req.replayError = errorMessage;
      req.replayLog('ERROR', 'Checkout failed');
      return res.status(504).json({
        success: false,
        traceId: req.traceId,
        error: errorMessage,
        inventory: inventoryData,
      });
    }

    return res.status(200).json({
      success: true,
      traceId: req.traceId,
      orderId: `ord_${req.traceId.replace('tr_', '')}`,
      inventory: inventoryData,
      payment: paymentData,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'HTTP 504 Gateway Timeout: Checkout failed';
    req.replayError = message;
    req.replayLog('ERROR', 'Checkout failed');
    return res.status(504).json({
      success: false,
      traceId: req.traceId,
      error: message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`[order-service] Listening on http://localhost:${PORT}`);
});

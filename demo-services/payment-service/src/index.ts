import cors from 'cors';
import express from 'express';
import { replayMiddleware } from './replay';

const app = express();
const PORT = Number(process.env.PORT) || 4003;

app.use(cors());
app.use(express.json());
app.use(replayMiddleware('payment-service'));

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'payment-service', port: PORT });
});

app.post('/charge-card', async (req, res) => {
  const simulateError = Boolean(req.body?.simulateError);

  if (simulateError) {
    // Simulate a 1500ms Stripe API timeout crash
    await delay(1500);
    const errorMessage =
      'HTTP 504 Gateway Timeout: Stripe API did not respond within 1500ms';
    req.replayError = errorMessage;
    req.replayLog('ERROR', 'Stripe API timed out');

    return res.status(504).json({
      charged: false,
      traceId: req.traceId,
      error: errorMessage,
    });
  }

  // Healthy path: 120ms card charge
  await delay(120);
  req.replayLog('INFO', 'Payment successful');

  return res.status(200).json({
    charged: true,
    provider: 'stripe',
    transactionId: `ch_${req.traceId.replace('tr_', '')}`,
    traceId: req.traceId,
  });
});

app.listen(PORT, () => {
  console.log(`[payment-service] Listening on http://localhost:${PORT}`);
});

'use strict';

let autocannon;
try {
  autocannon = require('autocannon');
} catch {
  console.error('Missing dependency: autocannon. Install it with: npm install -D autocannon');
  process.exit(1);
}

const TARGET_URL = process.env.LOAD_TEST_URL || 'http://localhost:4001';
const SERVER_URL = process.env.REPLAY_SERVER_URL || 'http://localhost:4000';
const CONNECTIONS = Number(process.env.LOAD_TEST_CONNECTIONS) || 300;
const TOTAL_REQUESTS = Number(process.env.LOAD_TEST_REQUESTS) || 500;
const TIMEOUT_SEC = Number(process.env.LOAD_TEST_TIMEOUT) || 30;

const CHECKOUT_HEADERS = { 'content-type': 'application/json' };

const HEALTHY_BODY = JSON.stringify({
  simulateError: false,
  itemSku: 'SKU_9081',
  amount: 49.99,
});

const ERROR_BODY = JSON.stringify({
  simulateError: true,
  itemSku: 'SKU_9081',
  amount: 49.99,
});

// 80% healthy checkouts (200 OK), 20% simulated Stripe timeouts (504)
let requestIndex = 0;

const MIXED_REQUESTS = [
  {
    method: 'POST',
    path: '/checkout',
    headers: CHECKOUT_HEADERS,
    setupRequest(req) {
      const isError = requestIndex % 5 === 4;
      requestIndex += 1;
      const body = isError ? ERROR_BODY : HEALTHY_BODY;
      req.body = body;
      req.headers = {
        ...req.headers,
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(body)),
      };
      return req;
    },
  },
];

function runLoadTest() {
  return new Promise((resolve, reject) => {
    const instance = autocannon(
      {
        url: TARGET_URL,
        connections: CONNECTIONS,
        amount: TOTAL_REQUESTS,
        timeout: TIMEOUT_SEC,
        requests: MIXED_REQUESTS,
      },
      (err, result) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(result);
      }
    );

    autocannon.track(instance, { renderProgressBar: true, renderResultsTable: false });
  });
}

async function checkReplayServer() {
  try {
    const res = await fetch(`${SERVER_URL}/health`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return `HTTP ${res.status}`;
    const data = await res.json();
    return data.status || 'ok';
  } catch {
    return 'unreachable';
  }
}

async function main() {
  console.log('\n=== Project Replay: Traffic Spike Load Test ===');
  console.log(`Target:      POST ${TARGET_URL}/checkout`);
  console.log(`Concurrency: ${CONNECTIONS} connections | Total: ${TOTAL_REQUESTS} requests (80% 200 OK / 20% 504)`);

  const result = await runLoadTest();
  const serverStatus = await checkReplayServer();

  console.log('\n=== Load Test Summary ===');
  console.log(`Completed Requests: ${result.requests.total} (avg ${result.requests.average} req/sec)`);
  console.log(`2xx Responses:      ${result['2xx']}`);
  console.log(`Non-2xx (504s):     ${result.non2xx}`);
  console.log(`Transport Errors:   ${result.errors} | Timeouts: ${result.timeouts}`);
  console.log(
    `Latency (ms):       avg=${result.latency.average} | p50=${result.latency.p50} | p97.5=${result.latency.p97_5} | p99=${result.latency.max === 0 ? 0 : result.latency.p99} | max=${result.latency.max}`
  );
  console.log(`Replay Server:      ${serverStatus} (${SERVER_URL}/health)\n`);
}

main().catch((err) => {
  console.error('Load test failed:', err.message);
  process.exit(1);
});

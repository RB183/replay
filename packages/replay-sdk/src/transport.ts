export interface TelemetrySpan {
  id: string;
  traceId: string;
  parentSpanId: string | null;
  service: string;
  operation: string;
  startTime: number;
  durationMs: number;
  status: number;
  error: string | null;
}

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface TelemetryLog {
  traceId: string;
  service: string;
  level: LogLevel;
  message: string;
  timestamp: string;
}

export interface TransportConfig {
  serviceName: string;
  collectorUrl: string;
  flushIntervalMs?: number;
  timeoutMs?: number;
}

const DEFAULT_FLUSH_INTERVAL_MS = 2000;
const DEFAULT_TIMEOUT_MS = 500;
const MAX_BATCH_SIZE = 50;

class TelemetryTransport {
  private spanBuffer: TelemetrySpan[] = [];
  private logBuffer: TelemetryLog[] = [];
  private serviceName = 'unknown-service';
  private collectorEndpoint = 'http://localhost:4000/v1/traces';
  private flushIntervalMs = DEFAULT_FLUSH_INTERVAL_MS;
  private timeoutMs = DEFAULT_TIMEOUT_MS;
  private timer: ReturnType<typeof setInterval> | null = null;

  public configure(config: TransportConfig): void {
    this.serviceName = config.serviceName;
    this.collectorEndpoint = this.normalizeEndpoint(config.collectorUrl);
    this.flushIntervalMs =
      config.flushIntervalMs && config.flushIntervalMs > 0
        ? config.flushIntervalMs
        : DEFAULT_FLUSH_INTERVAL_MS;
    this.timeoutMs =
      config.timeoutMs && config.timeoutMs > 0
        ? config.timeoutMs
        : DEFAULT_TIMEOUT_MS;
    this.startTimer();
  }

  public getCollectorPath(): string {
    try {
      return new URL(this.collectorEndpoint).pathname;
    } catch {
      return '/v1/traces';
    }
  }

  public addSpan(span: TelemetrySpan): void {
    this.spanBuffer.push(span);
    if (this.totalBuffered() >= MAX_BATCH_SIZE) {
      void this.flush();
    }
  }

  public addLog(log: TelemetryLog): void {
    this.logBuffer.push(log);
    if (this.totalBuffered() >= MAX_BATCH_SIZE) {
      void this.flush();
    }
  }

  public async flush(): Promise<void> {
    if (this.spanBuffer.length === 0 && this.logBuffer.length === 0) {
      return;
    }

    // Drain buffers synchronously before async I/O so concurrent writes are preserved cleanly.
    const spans = this.spanBuffer.splice(0, this.spanBuffer.length);
    const logs = this.logBuffer.splice(0, this.logBuffer.length);

    try {
      const response = await fetch(this.collectorEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-replay-internal': 'true',
        },
        body: JSON.stringify({
          serviceName: this.serviceName,
          spans,
          logs,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (response.body) {
        await response.body.cancel().catch(() => undefined);
      }
    } catch {
      // Fail-safe: silently drop network/timeout errors so host app never slows down or crashes.
    }
  }

  public async shutdown(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.flush();
  }

  private totalBuffered(): number {
    return this.spanBuffer.length + this.logBuffer.length;
  }

  private startTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }

    this.timer = setInterval(() => {
      void this.flush();
    }, this.flushIntervalMs);

    // Prevent the background flusher interval from keeping the Node.js event loop alive on exit.
    this.timer.unref();
  }

  private normalizeEndpoint(collectorUrl: string): string {
    const trimmed = collectorUrl.replace(/\/+$/, '');
    if (trimmed.endsWith('/v1/traces')) {
      return trimmed;
    }
    return `${trimmed}/v1/traces`;
  }
}

export const transport = new TelemetryTransport();

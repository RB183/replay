import { getTraceContext, type TraceContext } from './context';
import { logger } from './logger';
import {
  captureError,
  getRuntimeConfig,
  getTraceHeaders,
  replayErrorMiddleware,
  replayMiddleware,
  setRuntimeConfig,
  type ReplayHeaders,
  type SdkRuntimeConfig,
} from './propagator';
import {
  type LogLevel,
  type TelemetryLog,
  type TelemetrySpan,
  transport,
} from './transport';

export interface ReplayInitOptions {
  serviceName: string;
  collectorUrl?: string;
  sampleRate?: number;
  consoleOutput?: boolean;
}

export const ReplaySDK = {
  init(options: ReplayInitOptions): void {
    if (!options.serviceName || options.serviceName.trim() === '') {
      throw new Error('ReplaySDK.init requires a non-empty serviceName');
    }

    const sampleRate =
      options.sampleRate === undefined
        ? 1.0
        : Math.min(1, Math.max(0, options.sampleRate));

    const config: SdkRuntimeConfig = {
      serviceName: options.serviceName.trim(),
      collectorUrl: options.collectorUrl?.trim() || 'http://localhost:4000/v1/traces',
      sampleRate,
      consoleOutput: options.consoleOutput ?? true,
    };

    setRuntimeConfig(config);
    transport.configure(config.collectorUrl);
  },

  isInitialized(): boolean {
    return getRuntimeConfig() !== null;
  },

  getConfig(): Readonly<SdkRuntimeConfig> | null {
    return getRuntimeConfig();
  },

  async flush(): Promise<void> {
    await transport.flush();
  },

  async shutdown(): Promise<void> {
    await transport.shutdown();
  },
};

export {
  captureError,
  getTraceContext,
  getTraceHeaders,
  logger,
  replayErrorMiddleware,
  replayMiddleware,
};

export type {
  LogLevel,
  ReplayHeaders,
  SdkRuntimeConfig,
  TelemetryLog,
  TelemetrySpan,
  TraceContext,
};

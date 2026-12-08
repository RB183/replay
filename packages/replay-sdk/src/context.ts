import { AsyncLocalStorage } from 'node:async_hooks';

export interface TraceContext {
  traceId: string;
  spanId: string;
}

interface InternalTraceStore extends TraceContext {
  onError?: (errorText: string) => void;
}

const traceStorage = new AsyncLocalStorage<InternalTraceStore>();

export function runWithTraceContext<T>(
  context: TraceContext,
  fn: () => T,
  onError?: (errorText: string) => void
): T {
  return traceStorage.run({ ...context, onError }, fn);
}

export function getTraceContext(): TraceContext | undefined {
  const store = traceStorage.getStore();
  if (!store) {
    return undefined;
  }
  return {
    traceId: store.traceId,
    spanId: store.spanId,
  };
}

export function getTraceId(): string | undefined {
  return traceStorage.getStore()?.traceId;
}

export function getSpanId(): string | undefined {
  return traceStorage.getStore()?.spanId;
}

export function formatErrorValue(err: unknown): string {
  if (err instanceof Error) {
    return err.stack ?? `${err.name}: ${err.message}`;
  }
  if (typeof err === 'string') {
    return err;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function recordContextError(err: unknown): void {
  const store = traceStorage.getStore();
  if (store?.onError) {
    store.onError(formatErrorValue(err));
  }
}

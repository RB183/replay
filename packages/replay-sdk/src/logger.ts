import { formatErrorValue, getTraceId, recordContextError } from './context.js';
import { getRuntimeConfig } from './propagator.js';
import { type LogLevel, transport } from './transport.js';

function formatMessage(message: string, extra?: unknown): string {
  if (extra === undefined) {
    return message;
  }
  if (extra instanceof Error) {
    return `${message}: ${extra.message}`;
  }
  if (typeof extra === 'string') {
    return `${message} ${extra}`;
  }
  try {
    return `${message} ${JSON.stringify(extra)}`;
  } catch {
    return `${message} ${String(extra)}`;
  }
}

function emitLog(level: LogLevel, message: string, extra?: unknown): void {
  const config = getRuntimeConfig();
  const service = config?.serviceName ?? 'unknown-service';
  const traceId = getTraceId();
  const timestamp = new Date().toISOString();
  const formattedMessage = formatMessage(message, extra);

  if (level === 'ERROR' && extra instanceof Error) {
    recordContextError(extra);
  }

  if (traceId) {
    transport.addLog({
      traceId,
      service,
      level,
      message: formattedMessage,
      timestamp,
    });
  }

  if (config?.consoleOutput !== false) {
    const prefix = traceId ? `[${service}] [${traceId}]` : `[${service}]`;
    if (level === 'ERROR') {
      const suffix = extra instanceof Error ? `\n${formatErrorValue(extra)}` : '';
      console.error(`${timestamp} ERROR ${prefix} ${formattedMessage}${suffix}`);
    } else if (level === 'WARN') {
      console.warn(`${timestamp} WARN  ${prefix} ${formattedMessage}`);
    } else {
      console.log(`${timestamp} INFO  ${prefix} ${formattedMessage}`);
    }
  }
}

export const logger = {
  info(message: string, meta?: unknown): void {
    emitLog('INFO', message, meta);
  },

  warn(message: string, meta?: unknown): void {
    emitLog('WARN', message, meta);
  },

  error(message: string, errorOrMeta?: unknown): void {
    emitLog('ERROR', message, errorOrMeta);
  },
};

export type DataSourceMode = 'demo' | 'live';
export type RefreshIntervalSec = 3 | 5 | 10 | 30 | 0;

export interface ReplaySettings {
  dataMode: DataSourceMode;
  collectorApiUrl: string;
  serviceEndpoints: {
    'order-service': string;
    'inventory-service': string;
    'payment-service': string;
  };
  errorRateThresholdPct: number;
  latencyWarningMs: number;
  refreshIntervalSec: RefreshIntervalSec;
}

export const SETTINGS_STORAGE_KEY = 'project_replay_settings_v1';
export const SETTINGS_CHANGED_EVENT = 'replay-settings-changed';

export const DEFAULT_SETTINGS: ReplaySettings = {
  dataMode: 'demo',
  collectorApiUrl:
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:5000',
  serviceEndpoints: {
    'order-service':
      process.env.NEXT_PUBLIC_ORDER_SERVICE_URL?.replace(/\/$/, '') ||
      'http://localhost:4001',
    'inventory-service':
      process.env.NEXT_PUBLIC_INVENTORY_SERVICE_URL?.replace(/\/$/, '') ||
      'http://localhost:4002',
    'payment-service':
      process.env.NEXT_PUBLIC_PAYMENT_SERVICE_URL?.replace(/\/$/, '') ||
      'http://localhost:4003',
  },
  errorRateThresholdPct: 5,
  latencyWarningMs: 1500,
  refreshIntervalSec: 5,
};

export function loadSettings(): ReplaySettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReplaySettings>;
    return {
      dataMode: parsed.dataMode === 'live' ? 'live' : 'demo',
      collectorApiUrl:
        typeof parsed.collectorApiUrl === 'string' && parsed.collectorApiUrl.trim()
          ? parsed.collectorApiUrl.trim().replace(/\/$/, '')
          : DEFAULT_SETTINGS.collectorApiUrl,
      serviceEndpoints: {
        'order-service':
          parsed.serviceEndpoints?.['order-service']?.trim().replace(/\/$/, '') ||
          DEFAULT_SETTINGS.serviceEndpoints['order-service'],
        'inventory-service':
          parsed.serviceEndpoints?.['inventory-service']?.trim().replace(/\/$/, '') ||
          DEFAULT_SETTINGS.serviceEndpoints['inventory-service'],
        'payment-service':
          parsed.serviceEndpoints?.['payment-service']?.trim().replace(/\/$/, '') ||
          DEFAULT_SETTINGS.serviceEndpoints['payment-service'],
      },
      errorRateThresholdPct:
        typeof parsed.errorRateThresholdPct === 'number' &&
        parsed.errorRateThresholdPct >= 0 &&
        parsed.errorRateThresholdPct <= 100
          ? parsed.errorRateThresholdPct
          : DEFAULT_SETTINGS.errorRateThresholdPct,
      latencyWarningMs:
        typeof parsed.latencyWarningMs === 'number' && parsed.latencyWarningMs >= 10
          ? parsed.latencyWarningMs
          : DEFAULT_SETTINGS.latencyWarningMs,
      refreshIntervalSec:
        parsed.refreshIntervalSec === 3 ||
        parsed.refreshIntervalSec === 5 ||
        parsed.refreshIntervalSec === 10 ||
        parsed.refreshIntervalSec === 30 ||
        parsed.refreshIntervalSec === 0
          ? parsed.refreshIntervalSec
          : DEFAULT_SETTINGS.refreshIntervalSec,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ReplaySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event(SETTINGS_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSettings(): ReplaySettings {
  saveSettings(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

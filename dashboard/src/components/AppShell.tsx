'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  FileText,
  GitBranch,
  Loader2,
  Play,
  Search,
  Server,
  Settings,
  Zap,
} from 'lucide-react';
import {
  checkServicesHealth,
  triggerDemoCheckout,
  type ServiceHealth,
} from '@/lib/api';

interface AppShellProps {
  children: React.ReactNode;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  onDemoTriggered?: (result: {
    traceId: string;
    status: number;
    durationMs: number;
    liveServiceReached: boolean;
  }) => void;
}

export function AppShell({
  children,
  searchQuery = '',
  onSearchChange,
  onDemoTriggered,
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isMetricsActive = pathname?.startsWith('/metrics') ?? false;
  const isServicesActive = pathname?.startsWith('/services') ?? false;
  const isLogsActive = pathname?.startsWith('/logs') ?? false;
  const isSettingsActive = pathname?.startsWith('/settings') ?? false;
  const isExplorerActive =
    !isMetricsActive && !isServicesActive && !isLogsActive && !isSettingsActive;
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [services, setServices] = useState<ServiceHealth[]>([]);
  const [triggeringMode, setTriggeringMode] = useState<'normal' | 'crash' | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    const pollHealth = async () => {
      const status = await checkServicesHealth();
      if (active) setServices(status);
    };
    pollHealth();
    const interval = setInterval(pollHealth, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const onlineCount = services.filter((s) => s.online).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = localSearch.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('tr_')) {
      router.push(`/traces/${encodeURIComponent(trimmed)}`);
      return;
    }
    if (onSearchChange) {
      onSearchChange(trimmed);
    } else {
      router.push(`/?search=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleTrigger = async (simulateError: boolean) => {
    setTriggeringMode(simulateError ? 'crash' : 'normal');
    try {
      const result = await triggerDemoCheckout(simulateError);
      setToast(
        `${result.status === 200 ? '200 OK' : '504 Timeout'} • ${result.traceId} (${result.durationMs} ms)`
      );
      setTimeout(() => setToast(null), 4000);
      onDemoTriggered?.(result);
    } finally {
      setTriggeringMode(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#090e1a] text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#1e293b] bg-[#0c1322]/95 px-4 backdrop-blur sm:px-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md shadow-blue-500/20">
              <GitBranch className="h-5 w-5 text-white" />
            </div>
            <span className="text-base font-bold tracking-tight text-white group-hover:text-blue-300 transition-colors">
              Project Replay
            </span>
          </Link>
          <span className="hidden rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300 sm:inline-flex">
            v1.0.2 • Live
          </span>
        </div>

        {/* Center: Search Trace ID / Service / Endpoint */}
        <form onSubmit={handleSearchSubmit} className="hidden max-w-md flex-1 md:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                onSearchChange?.(e.target.value);
              }}
              placeholder="Paste Trace ID (e.g., tr_8f92a3e1bc94) & press Enter..."
              className="w-full rounded-lg border border-[#233048] bg-[#111827] py-1.5 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </form>

        {/* Right: Demo Trigger Buttons + Services Status */}
        <div className="flex items-center gap-2.5">
          {toast && (
            <span className="hidden rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 font-mono text-[11px] text-blue-300 xl:inline-flex">
              {toast}
            </span>
          )}

          <button
            type="button"
            disabled={triggeringMode !== null}
            onClick={() => handleTrigger(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
            title="Calls POST http://localhost:4001/checkout with simulateError: false"
          >
            {triggeringMode === 'normal' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Test Normal Checkout</span>
            <span className="sm:hidden">200 Test</span>
          </button>

          <button
            type="button"
            disabled={triggeringMode !== null}
            onClick={() => handleTrigger(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
            title="Calls POST http://localhost:4001/checkout with simulateError: true"
          >
            {triggeringMode === 'crash' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Simulate 504 Crash</span>
            <span className="sm:hidden">504 Crash</span>
          </button>

          <div
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium lg:inline-flex ${
              onlineCount === 3
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : onlineCount > 0
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-[#233048] bg-[#111827] text-slate-400'
            }`}
            title={
              services.length > 0
                ? services
                    .map((s) => `${s.name} (${s.port}): ${s.online ? 'Online' : 'Offline'}`)
                    .join('\n')
                : 'Checking demo services...'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                onlineCount === 3
                  ? 'bg-emerald-400'
                  : onlineCount > 0
                    ? 'bg-amber-400'
                    : 'bg-slate-500'
              }`}
            />
            Services: {onlineCount}/3 {onlineCount === 3 ? 'Healthy' : 'Demo'}
          </div>
        </div>
      </header>

      {/* Body: Left Sidebar + Main Workspace */}
      <div className="flex flex-1">
        {/* Left Navigation Sidebar */}
        <aside className="hidden w-20 shrink-0 flex-col items-center gap-2 border-r border-[#1e293b] bg-[#0b1120] py-4 sm:flex">
          <Link
            href="/"
            className={`flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${
              isExplorerActive
                ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                : 'text-slate-400 hover:bg-[#131d31] hover:text-slate-200'
            }`}
          >
            <Activity className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-tight">
              Trace Explorer
            </span>
          </Link>

          <Link
            href="/metrics"
            className={`flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${
              isMetricsActive
                ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                : 'text-slate-400 hover:bg-[#131d31] hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-tight">
              Metrics
            </span>
          </Link>

          <Link
            href="/services"
            className={`flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${
              isServicesActive
                ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                : 'text-slate-400 hover:bg-[#131d31] hover:text-slate-200'
            }`}
          >
            <Server className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-tight">
              Services
            </span>
          </Link>

          <Link
            href="/logs"
            className={`flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${
              isLogsActive
                ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                : 'text-slate-400 hover:bg-[#131d31] hover:text-slate-200'
            }`}
          >
            <FileText className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-tight">
              Logs
            </span>
          </Link>

          <Link
            href="/settings"
            className={`flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${
              isSettingsActive
                ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                : 'text-slate-400 hover:bg-[#131d31] hover:text-slate-200'
            }`}
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-tight">
              Settings
            </span>
          </Link>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-x-hidden p-4 sm:p-6">
          {/* Mobile Tab Switcher */}
          <div className="mb-4 flex items-center gap-2 sm:hidden">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isExplorerActive
                  ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                  : 'border border-[#233048] bg-[#111827] text-slate-400'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Trace Explorer
            </Link>
            <Link
              href="/metrics"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isMetricsActive
                  ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                  : 'border border-[#233048] bg-[#111827] text-slate-400'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Metrics
            </Link>
            <Link
              href="/services"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isServicesActive
                  ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                  : 'border border-[#233048] bg-[#111827] text-slate-400'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              Services
            </Link>
            <Link
              href="/logs"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isLogsActive
                  ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                  : 'border border-[#233048] bg-[#111827] text-slate-400'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Logs
            </Link>
            <Link
              href="/settings"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                isSettingsActive
                  ? 'border border-blue-500/40 bg-blue-600/20 text-blue-300'
                  : 'border border-[#233048] bg-[#111827] text-slate-400'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </Link>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

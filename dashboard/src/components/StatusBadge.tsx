import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface StatusBadgeProps {
  status: number;
  variant?: 'compact' | 'detailed' | 'text';
}

export function StatusBadge({ status, variant = 'compact' }: StatusBadgeProps) {
  const isError = status >= 400;

  if (variant === 'text') {
    if (isError) {
      return (
        <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {status === 504 ? '504 Gateway Timeout' : `${status} Error`}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        {status} OK
      </span>
    );
  }

  if (variant === 'detailed') {
    if (isError) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1 text-xs font-semibold tracking-wide text-red-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {status === 504 ? '504 Gateway Timeout' : `${status} ERROR`}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {status} OK
      </span>
    );
  }

  // compact pill (for Explorer table & Waterfall rows)
  if (isError) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-bold tracking-wide text-red-400">
        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
        {status} ERROR
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold tracking-wide text-emerald-400">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      {status} OK
    </span>
  );
}

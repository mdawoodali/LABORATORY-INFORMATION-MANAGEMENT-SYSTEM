"use client";

import React from 'react';
import { Check, CloudOff, Loader2, CircleDot } from 'lucide-react';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'offline';

export default function SaveStatusBadge({ status, dark = false }: { status: SaveStatus; dark?: boolean }) {
  if (status === 'saving') {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
          dark ? 'bg-blue-500/20 text-blue-200 border border-blue-400/30' : 'bg-blue-50 text-blue-700 border border-blue-200'
        }`}
        title="Saving changes..."
      >
        <Loader2 size={10} className="animate-spin" />
        <span>Saving...</span>
      </span>
    );
  }

  if (status === 'offline') {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
          dark ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30' : 'bg-amber-50 text-amber-800 border border-amber-200'
        }`}
        title="Cloud unreachable — saved safely on this device"
      >
        <CloudOff size={10} />
        <span>Offline Saved</span>
      </span>
    );
  }

  if (status === 'unsaved') {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
          dark ? 'bg-slate-700 text-slate-200 border border-slate-600' : 'bg-slate-100 text-slate-600 border border-slate-200'
        }`}
        title="Unsaved changes — auto-saves after 3s of inactivity"
      >
        <CircleDot size={10} />
        <span>Unsaved</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
        dark ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      }`}
      title="All changes synced and saved"
    >
      <Check size={10} />
      <span>Saved</span>
    </span>
  );
}

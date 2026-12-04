"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, FileText, Receipt, ScrollText, Settings, RefreshCw, Plus, X, ArrowRight } from 'lucide-react';

export interface CommandPaletteFileItem {
  id: string;
  reportNo: string;
  applicant: string;
  date: string;
  type: string;
  status: string;
  searchableText?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  files: CommandPaletteFileItem[];
  onOpenFile: (file: CommandPaletteFileItem) => void;
  onNewReport: () => void;
  onNewInvoice: () => void;
  onNewLetterhead: () => void;
  onOpenSettings: () => void;
  onSyncNow: () => void;
}

interface PaletteEntry {
  key: string;
  kind: 'action' | 'file';
  title: string;
  subtitle: string;
  badge?: string;
  icon: 'new-report' | 'new-invoice' | 'new-letterhead' | 'settings' | 'sync' | 'report' | 'invoice' | 'letterhead';
  onSelect: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  files,
  onOpenFile,
  onNewReport,
  onNewInvoice,
  onNewLetterhead,
  onOpenSettings,
  onSyncNow,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => {
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    const actions: PaletteEntry[] = [
      {
        key: 'act-new-report',
        kind: 'action',
        title: 'New Lab Report',
        subtitle: 'Create a blank PQS ISO 9001 test report',
        badge: 'Action',
        icon: 'new-report',
        onSelect: () => { onClose(); onNewReport(); },
      },
      {
        key: 'act-new-invoice',
        kind: 'action',
        title: 'New Invoice',
        subtitle: 'Create a new laboratory service invoice',
        badge: 'Action',
        icon: 'new-invoice',
        onSelect: () => { onClose(); onNewInvoice(); },
      },
      {
        key: 'act-new-letterhead',
        kind: 'action',
        title: 'New Letterhead',
        subtitle: 'Create a new official PQS letterhead',
        badge: 'Action',
        icon: 'new-letterhead',
        onSelect: () => { onClose(); onNewLetterhead(); },
      },
      {
        key: 'act-sync',
        kind: 'action',
        title: 'Sync Cloud & Local Backups Now',
        subtitle: 'Refresh files, dropdown options, and desktop backups',
        badge: 'Sync',
        icon: 'sync',
        onSelect: () => { onClose(); onSyncNow(); },
      },
      {
        key: 'act-settings',
        kind: 'action',
        title: 'Open System Settings',
        subtitle: 'Backup path, JSON export/import, signature',
        badge: 'Settings',
        icon: 'settings',
        onSelect: () => { onClose(); onOpenSettings(); },
      },
    ];

    const matchedActions = q
      ? actions.filter((a) => `${a.title} ${a.subtitle}`.toLowerCase().includes(q))
      : actions;

    const matchedFiles: PaletteEntry[] = files
      .filter((f) => {
        if (!q) return true;
        const hay = `${f.reportNo} ${f.applicant} ${f.type} ${f.date} ${f.status} ${f.searchableText || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12)
      .map((f) => ({
        key: `file-${f.id}`,
        kind: 'file',
        title: `${f.reportNo} — ${f.applicant || 'Untitled'}`,
        subtitle: `${f.date} • ${f.status}`,
        badge: f.type,
        icon: f.type === 'invoice' ? 'invoice' : f.type === 'letterhead' ? 'letterhead' : 'report',
        onSelect: () => { onClose(); onOpenFile(f); },
      }));

    return q ? [...matchedFiles, ...matchedActions] : [...matchedActions, ...matchedFiles];
  }, [query, files, onClose, onNewReport, onNewInvoice, onNewLetterhead, onOpenSettings, onSyncNow, onOpenFile]);

  const safeActiveIndex = entries.length === 0 ? 0 : Math.min(activeIndex, entries.length - 1);

  if (!isOpen) return null;

  const renderIcon = (icon: PaletteEntry['icon']) => {
    switch (icon) {
      case 'new-report':
      case 'new-invoice':
      case 'new-letterhead':
        return <Plus size={15} className="text-[#2b579a]" />;
      case 'settings':
        return <Settings size={15} className="text-slate-600" />;
      case 'sync':
        return <RefreshCw size={15} className="text-emerald-600" />;
      case 'invoice':
        return <Receipt size={15} className="text-orange-600" />;
      case 'letterhead':
        return <ScrollText size={15} className="text-indigo-600" />;
      default:
        return <FileText size={15} className="text-[#2b579a]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
          <Search size={17} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (entries.length > 0 ? (i + 1) % entries.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (entries.length > 0 ? (i - 1 + entries.length) % entries.length : 0));
              } else if (e.key === 'Enter' && entries[safeActiveIndex]) {
                e.preventDefault();
                entries[safeActiveIndex].onSelect();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Jump to Report #, Client, Test, or Action..."
            className="flex-1 text-sm text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            title="Close (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto py-1.5">
          {entries.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">
              No matching files or actions found for &quot;{query}&quot;
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isSelected = idx === safeActiveIndex;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={entry.onSelect}
                  className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
                    isSelected ? 'bg-blue-50 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                    {renderIcon(entry.icon)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-sm font-semibold truncate">{entry.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">{entry.subtitle}</div>
                  </div>
                  {entry.badge && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                      {entry.badge}
                    </span>
                  )}
                  {isSelected && <ArrowRight size={14} className="text-[#2b579a] shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10.5px] text-slate-400">
          <span>↑↓ Navigate • Enter Open • Esc Close</span>
          <span className="font-mono font-semibold text-slate-500">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}

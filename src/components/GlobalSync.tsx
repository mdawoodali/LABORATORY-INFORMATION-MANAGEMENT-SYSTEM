"use client";

import { useEffect } from 'react';
import { pullGlobalSettings } from '@/lib/sync';
import { supabase } from '@/lib/supabase';

const HEARTBEAT_STORAGE_KEY = 'sr_last_supabase_heartbeat';
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export default function GlobalSync() {
  useEffect(() => {
    pullGlobalSettings();

    // Throttled client-side heartbeat to help keep Supabase database active
    try {
      const lastPing = Number(localStorage.getItem(HEARTBEAT_STORAGE_KEY) || '0');
      const now = Date.now();
      if (now - lastPing > TWELVE_HOURS_MS) {
        supabase
          .from('receipts')
          .upsert({
            id: 'SYSTEM_HEARTBEAT',
            password: 'admin',
            data: {
              type: 'system_heartbeat',
              lastPingAt: new Date(now).toISOString(),
              source: 'client-app',
            },
          })
          .then(({ error }) => {
            if (!error) {
              localStorage.setItem(HEARTBEAT_STORAGE_KEY, String(now));
            }
          });
      }
    } catch {
      // Ignore client heartbeat errors silently
    }
  }, []);

  return null;
}

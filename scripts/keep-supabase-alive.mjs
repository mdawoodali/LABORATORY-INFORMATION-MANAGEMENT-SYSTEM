/**
 * Supabase Keep-Alive Heartbeat Script
 * Prevents Supabase Free Tier projects from auto-pausing due to 7-day inactivity
 * by performing both a real database SELECT and a lightweight heartbeat UPSERT.
 */

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://mrskydxtqadibddtvkrk.supabase.co';

const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yc2t5ZHh0cWFkaWJkZHR2a3JrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY3MTg1ODUsImV4cCI6MjEwMjI5NDU4NX0.tHoRJg1FOYFDUNA0rPivEhhD2dXAKqyql_e16TQkG70';

const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

async function keepAlive() {
  const now = new Date().toISOString();
  console.log(`[Supabase Keep-Alive] Starting heartbeat at ${now}`);

  // 1. Lightweight read query against Postgres via PostgREST
  const readRes = await fetch(`${SUPABASE_URL}/rest/v1/receipts?select=id&limit=1`, {
    method: 'GET',
    headers,
  });

  if (!readRes.ok) {
    const body = await readRes.text();
    throw new Error(`Read check failed (${readRes.status}): ${body.slice(0, 300)}`);
  }
  console.log(`[Supabase Keep-Alive] Read check OK (${readRes.status})`);

  // 2. Lightweight write/upsert on dedicated hidden SYSTEM_HEARTBEAT record
  const upsertRes = await fetch(`${SUPABASE_URL}/rest/v1/receipts`, {
    method: 'POST',
    headers: {
      ...headers,
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id: 'SYSTEM_HEARTBEAT',
      password: 'admin',
      data: {
        type: 'system_heartbeat',
        lastPingAt: now,
        source: process.env.GITHUB_ACTIONS ? 'github-actions' : 'manual-script',
      },
      created_at: now,
    }),
  });

  if (!upsertRes.ok) {
    const body = await upsertRes.text();
    throw new Error(`Heartbeat upsert failed (${upsertRes.status}): ${body.slice(0, 300)}`);
  }

  console.log(`[Supabase Keep-Alive] Heartbeat upsert OK (${upsertRes.status}) at ${now}`);
}

keepAlive().catch((err) => {
  console.error('[Supabase Keep-Alive] FAILED:', err);
  process.exit(1);
});

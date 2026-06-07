const crypto = require('crypto');

function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

function siteUrl(event) {
  const configured = process.env.SITE_URL || process.env.URL || '';
  if (configured) return configured.replace(/\/$/, '');
  const proto = event.headers['x-forwarded-proto'] || 'https';
  const host = event.headers.host || 'localhost:8888';
  return `${proto}://${host}`;
}

function ipFromEvent(event) {
  const raw = event.headers['x-nf-client-connection-ip'] || event.headers['client-ip'] || event.headers['x-forwarded-for'] || '';
  return String(raw).split(',')[0].trim() || 'unknown';
}

function hash(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

function supabaseEnv() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url) throw new Error('Missing SUPABASE_URL');
  return { url: url.replace(/\/$/, ''), serviceKey, anonKey };
}

async function supabaseRequest(path, { method = 'GET', body, key, headers = {} } = {}) {
  const { url, serviceKey } = supabaseEnv();
  const token = key || serviceKey;
  if (!token) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: token,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    const msg = data?.message || data?.error_description || data?.error || text || `Supabase error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

async function upsert(table, payload, conflict) {
  const path = conflict ? `${table}?on_conflict=${encodeURIComponent(conflict)}` : table;
  return supabaseRequest(path, {
    method: 'POST',
    body: payload,
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
  });
}

async function verifyUserFromBearer(authHeader) {
  const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const { url, anonKey } = supabaseEnv();
  if (!anonKey) throw new Error('Missing SUPABASE_ANON_KEY');
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

async function activeAccessForEmail(email) {
  const safe = encodeURIComponent(String(email || '').toLowerCase());
  if (!safe) return null;
  const now = new Date().toISOString();
  const rows = await supabaseRequest(`btc_paid_subscriptions?select=*&email=eq.${safe}&order=updated_at.desc&limit=1`);
  const sub = Array.isArray(rows) ? rows[0] : null;
  if (!sub) return null;
  const status = String(sub.status || '').toLowerCase();
  const trialEnd = sub.trial_end ? new Date(sub.trial_end).toISOString() : null;
  const periodEnd = sub.current_period_end ? new Date(sub.current_period_end).toISOString() : null;
  const notExpired = (trialEnd && trialEnd > now) || (periodEnd && periodEnd > now);
  const activeStatuses = ['active', 'trialing', 'paid'];
  if (activeStatuses.includes(status) && notExpired) return sub;
  return null;
}

async function validPreview(token) {
  const safeToken = encodeURIComponent(String(token || '').trim());
  if (!safeToken) return null;
  const now = new Date().toISOString();
  const rows = await supabaseRequest(`btc_paid_preview_attempts?select=*&preview_token=eq.${safeToken}&expires_at=gt.${encodeURIComponent(now)}&limit=1`);
  return Array.isArray(rows) ? rows[0] : null;
}

module.exports = { json, siteUrl, ipFromEvent, hash, randomToken, supabaseRequest, upsert, verifyUserFromBearer, activeAccessForEmail, validPreview, supabaseEnv };

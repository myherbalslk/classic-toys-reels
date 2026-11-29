// Small shared helpers for the pipeline scripts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const readJSON = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n'); };
export const HISTORY = path.join(ROOT, 'data', 'history.json');
export const USED = path.join(ROOT, 'data', 'used-toys.json');
export const env = (k, req = false) => { const v = process.env[k]; if (req && !v) throw new Error(`missing secret/env ${k}`); return v || ''; };

export async function googleAccessToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('YT_CLIENT_ID', true), client_secret: env('YT_CLIENT_SECRET', true), refresh_token: env('YT_REFRESH_TOKEN', true), grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Google token refresh failed: ' + JSON.stringify(j));
  return j.access_token;
}

export const FB_VER = () => env('FB_GRAPH_VERSION') || 'v23.0';
export async function fb(pathAndQuery, opts = {}) {
  const u = new URL(`https://graph.facebook.com/${FB_VER()}/${pathAndQuery.replace(/^\//, '')}`);
  if (!u.searchParams.has('access_token')) u.searchParams.set('access_token', env('FB_PAGE_TOKEN', true));
  const r = await fetch(u, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Facebook ${pathAndQuery.split('?')[0]}: ${JSON.stringify(j.error || j)}`);
  return j;
}

export const toyKey = s => (s || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');

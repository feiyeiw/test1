#!/usr/bin/env node
/**
 * Restore Cloudflare KV content from ops/backups/kv-backup-latest.json via the
 * admin HTTP API (uses admin login credentials only, no Cloudflare token needed).
 *
 * Safe by default:
 *   - restores ONLY records missing on the live site (never overwrites live edits)
 *   - pass --overwrite to overwrite matching live records with backup versions
 *   - pass --dry to print the plan without writing anything
 *
 * Credentials: ADMIN_USERNAME + ADMIN_PASSWORD env vars, or ops/.ops-credentials.json
 * Usage:
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD='...' node ops/restore-kv.mjs --dry
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD='...' node ops/restore-kv.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPS_DIR = path.dirname(fileURLToPath(import.meta.url));
const CRED_FILE = path.join(OPS_DIR, '.ops-credentials.json');
const inputArg = process.argv.find(a => a.startsWith('--input='));
const IN = inputArg ? path.resolve(inputArg.slice(8)) : path.join(OPS_DIR, 'backups', 'kv-backup-latest.json');
const OVERWRITE = process.argv.includes('--overwrite');
const DRY = process.argv.includes('--dry');
const SITE = (process.argv.find(a => a.startsWith('--site='))?.slice(7) || process.env.SITE_URL || 'https://13asrs.com').replace(/\/+$/, '');

if (!fs.existsSync(IN)) { console.error(`Backup file not found: ${IN}`); process.exit(1); }
const backup = JSON.parse(fs.readFileSync(IN, 'utf8'));

let username = process.env.ADMIN_USERNAME || '', password = process.env.ADMIN_PASSWORD || '';
if ((!username || !password) && fs.existsSync(CRED_FILE)) {
  const j = JSON.parse(fs.readFileSync(CRED_FILE, 'utf8'));
  username = username || j.username || ''; password = password || j.password || '';
}
if (!username || !password) { console.error('Set ADMIN_USERNAME and ADMIN_PASSWORD'); process.exit(1); }

const lr = await fetch(`${SITE}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password }),
});
const lj = await lr.json().catch(() => ({}));
if (!lr.ok || !lj.token) { console.error('Login failed:', lr.status, JSON.stringify(lj)); process.exit(1); }
const token = lj.token;
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const getJson = async u => { const r = await fetch(u, { headers }); return r.ok ? r.json() : null; };

const liveBlogIds = new Set((await getJson(`${SITE}/api/admin/blogs`))?.map(b => b.id) || []);
const livePages = new Set((await getJson(`${SITE}/api/admin/pages`))?.map(p => p.page) || []);

let created = 0, updated = 0, skipped = 0, failed = 0;

for (const b of backup.blogs || []) {
  const exists = liveBlogIds.has(b.id);
  if (exists && !OVERWRITE) { skipped++; continue; }
  if (DRY) { exists ? updated++ : created++; continue; }
  let r;
  if (exists) {
    r = await fetch(`${SITE}/api/admin/blogs/${encodeURIComponent(b.id)}`, { method: 'PUT', headers, body: JSON.stringify({ ...b, id: b.id }) });
  } else {
    r = await fetch(`${SITE}/api/admin/blogs`, { method: 'POST', headers, body: JSON.stringify(b) });
  }
  if (r.ok) { exists ? updated++ : created++; } else {
    failed++; console.error(`FAIL blog ${b.id} (${b.fileName}): ${r.status} ${(await r.text()).slice(0, 160)}`);
  }
}

for (const p of backup.pages || []) {
  const exists = livePages.has(p.page);
  if (exists && !OVERWRITE) { skipped++; continue; }
  if (DRY) { exists ? updated++ : created++; continue; }
  const r = await fetch(`${SITE}/api/admin/pages/${encodeURIComponent(p.page)}`, {
    method: 'PUT', headers, body: JSON.stringify({ ...p, page: p.page }),
  });
  if (r.ok) { exists ? updated++ : created++; } else {
    failed++; console.error(`FAIL page ${p.page}: ${r.status} ${(await r.text()).slice(0, 160)}`);
  }
}

console.log(`${DRY ? '[DRY RUN] ' : ''}Restore summary -> created: ${created}, updated: ${updated}, skipped(existing): ${skipped}, failed: ${failed}`);
if (failed) process.exit(1);

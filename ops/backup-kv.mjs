#!/usr/bin/env node
/**
 * Back up Cloudflare KV content (all blog/case posts including drafts, and all
 * page modules such as home / solutions / industries) to a JSON file in the repo:
 *   ops/backups/kv-backup-latest.json
 *
 * Uses ONLY the site's admin HTTP API + login credentials — NO Cloudflare API
 * token and NO extra KV permission needed.
 *
 * Credentials (choose one):
 *   1) env vars: ADMIN_USERNAME and ADMIN_PASSWORD
 *   2) gitignored local file: ops/.ops-credentials.json  {"username":"...","password":"..."}
 *
 * Usage:
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD='...' node ops/backup-kv.mjs
 *   node ops/backup-kv.mjs --site=https://13asrs.com
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPS_DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(OPS_DIR, 'backups', 'kv-backup-latest.json');
const CRED_FILE = path.join(OPS_DIR, '.ops-credentials.json');
const SITE = (process.argv.find(a => a.startsWith('--site='))?.slice(7) || process.env.SITE_URL || 'https://13asrs.com').replace(/\/+$/, '');

let username = process.env.ADMIN_USERNAME || '';
let password = process.env.ADMIN_PASSWORD || '';
if ((!username || !password) && fs.existsSync(CRED_FILE)) {
  const j = JSON.parse(fs.readFileSync(CRED_FILE, 'utf8'));
  username = username || j.username || '';
  password = password || j.password || '';
}
if (!username || !password) {
  console.error(`ERROR: set ADMIN_USERNAME and ADMIN_PASSWORD (or create ${CRED_FILE})`);
  process.exit(1);
}

async function login() {
  const r = await fetch(`${SITE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.token) { console.error('Login failed:', r.status, JSON.stringify(j)); process.exit(1); }
  return j.token;
}

async function getJson(url, token) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`GET ${url} -> ${r.status}`);
  return r.json();
}

async function mapPool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]); }
  }));
  return out;
}

const token = await login();
const blogIndex = await getJson(`${SITE}/api/admin/blogs`, token);
const blogs = await mapPool(blogIndex, 6, item => getJson(`${SITE}/api/admin/blogs/${encodeURIComponent(item.id)}`, token));

const pageIndex = await getJson(`${SITE}/api/admin/pages`, token);
const pages = await mapPool(pageIndex, 4, item => getJson(`${SITE}/api/admin/pages/${encodeURIComponent(item.page)}`, token));

const backup = {
  savedAt: new Date().toISOString(),
  source: SITE,
  counts: { posts: blogs.length, pages: pages.length },
  blogs,
  pages,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(backup, null, 1) + '\n');
console.log(`Saved KV backup -> ${OUT}`);
console.log(`posts=${blogs.length} (published=${blogs.filter(b => b.status === 'published').length}, draft=${blogs.filter(b => b.status !== 'published').length}), pages=${pages.length}`);
console.log('Next: commit ops/backups/kv-backup-latest.json and push to GitHub so the backup is versioned offsite.');

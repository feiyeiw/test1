#!/usr/bin/env node
/**
 * Post-publish discovery & indexing notifier for 13asrs.com.
 *
 * What it does (real, active protocols only — no dead 2023 ping endpoints):
 *   1. Bing + IndexNow network (Bing, Yandex, Seznam.cz, Naver, Yep):
 *      verifies the public IndexNow key file on https://13asrs.com first, then
 *      POSTs new/changed URLs to IndexNow.
 *   2. Optional (only when env vars are set):
 *      - BING_WEBMASTER_API_KEY : Bing Webmaster URL Submission API (SubmitUrlbatch)
 *      - BAIDU_PUSH_TOKEN       : Baidu Search Resource Platform active push
 *      - PUBSUBHUBBUB_URL       : custom RSS feed hub to ping on publish
 *
 * What it deliberately does NOT call:
 *   - https://www.google.com/ping?sitemap=...  (officially retired by Google in Jan 2024)
 *   - Google Indexing API                      (only for JobPosting / BroadcastEvent;
 *                                               calling it for blogs has no effect)
 *   Google discovers new pages through sitemap.xml (auto-refreshed by build.js),
 *   contextual internal links from existing pages, and GSC manual URL Inspection.
 *
 * Usage:
 *   node ops/notify-search.mjs                       # auto: only URLs new since last run / HEAD
 *   node ops/notify-search.mjs --all                 # push every URL in sitemap.xml
 *   node ops/notify-search.mjs --urls=https://13asrs.com/blog/a/,https://13asrs.com/blog/b/
 *   node ops/notify-search.mjs --file=urls.txt       # one URL per line
 *   node ops/notify-search.mjs --dry                 # show what would be pushed, do nothing
 *
 * Safe to run any number of times. Exit code is non-zero on IndexNow failure so
 * callers (redeploy.sh/.ps1) can log a warning without rolling back the site.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_FILE = path.join(ROOT, 'ops', '.notified-urls.json');
const HOST = '13asrs.com';
const ORIGIN = `https://${HOST}`;

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(`--${name}`);
const getOpt = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};

const DRY = hasFlag('dry');
const ALL = hasFlag('all');

function log(...m) { console.log('[notify-search]', ...m); }
function warn(...m) { console.warn('[notify-search WARN]', ...m); }

async function fetchWithTimeout(url, opts = {}, ms = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, redirect: 'follow' });
  } finally {
    clearTimeout(t);
  }
}

function readCurrentSitemapUrls() {
  const candidates = [path.join(ROOT, 'dist', 'sitemap.xml'), path.join(ROOT, 'sitemap.xml')];
  const file = candidates.find((p) => fs.existsSync(p));
  if (!file) throw new Error('sitemap.xml not found in dist/ or repo root. Run npm run build first.');
  const xml = fs.readFileSync(file, 'utf8');
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => u.startsWith(ORIGIN));
}

function readHeadSitemapUrls() {
  try {
    const xml = execFileSync('git', ['show', 'HEAD:sitemap.xml'], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].trim());
  } catch {
    return [];
  }
}

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { notified: [] }; }
}

function writeState(notifiedSet) {
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify({ updatedAt: new Date().toISOString(), notified: [...notifiedSet].sort() }, null, 2) + '\n',
    'utf8'
  );
}

function findKey() {
  if (process.env.INDEXNOW_KEY) return process.env.INDEXNOW_KEY.trim();
  const hit = fs.readdirSync(ROOT).find((f) => /^[0-9a-f]{32,64}\.txt$/i.test(f));
  if (hit) return hit.slice(0, -4);
  throw new Error('IndexNow key file (<key>.txt) missing in repo root. Generate with: node -e "require(\'fs\').writeFileSync(require(\'crypto\').randomBytes(16).toString(\'hex\')+\'.txt\', process.argv[1])" <32hex>');
}

function ensureLocalKeyFiles(key) {
  const rootKeyFile = path.join(ROOT, `${key}.txt`);
  if (!fs.existsSync(rootKeyFile)) fs.writeFileSync(rootKeyFile, key, 'utf8');
  const distDir = path.join(ROOT, 'dist');
  if (fs.existsSync(distDir)) {
    const distKeyFile = path.join(distDir, `${key}.txt`);
    if (!fs.existsSync(distKeyFile)) fs.copyFileSync(rootKeyFile, distKeyFile);
  }
}

async function verifyLiveKey(key) {
  const keyLocation = `${ORIGIN}/${key}.txt`;
  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      const res = await fetchWithTimeout(keyLocation, { cache: 'no-store' }, 15000);
      const body = (await res.text()).trim();
      if (res.status === 200 && body === key) {
        log(`Key verified live at ${keyLocation} (attempt ${attempt})`);
        return keyLocation;
      }
      warn(`Key file not ready (attempt ${attempt}/12): HTTP ${res.status}, body length ${body.length}`);
    } catch (err) {
      warn(`Key file fetch error (attempt ${attempt}/12): ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`IndexNow key URL ${keyLocation} did not return the key within 60s. Make sure it was deployed to 13asrs.com root.`);
}

function chunks(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function submitIndexNow(key, keyLocation, urlList) {
  const endpoints = [
    'https://api.indexnow.org/indexnow',
    'https://www.bing.com/indexnow',
  ];
  let lastError = null;

  for (const batch of chunks(urlList, 500)) {
    const payload = JSON.stringify({ host: HOST, key, keyLocation, urlList: batch });
    let ok = false;
    for (const endpoint of endpoints) {
      try {
        const res = await fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: payload,
        }, 25000);
        const text = (await res.text()).slice(0, 300);
        log(`IndexNow POST ${endpoint} (${batch.length} URLs) -> HTTP ${res.status}${text ? ' ' + text : ''}`);
        if (res.status >= 200 && res.status < 300) { ok = true; break; }
        lastError = new Error(`HTTP ${res.status} from ${endpoint}`);
      } catch (err) {
        warn(`IndexNow error via ${endpoint}: ${err.message}`);
        lastError = err;
      }
    }
    if (!ok) throw lastError || new Error('IndexNow submission failed');
  }
}

async function optionalPushers(urlList) {
  if (process.env.BING_WEBMASTER_API_KEY) {
    for (const batch of chunks(urlList, 500)) {
      try {
        const res = await fetchWithTimeout(
          `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlbatch?apikey=${encodeURIComponent(process.env.BING_WEBMASTER_API_KEY.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ siteUrl: ORIGIN, urlList: batch }),
          },
          25000
        );
        log(`Bing WMT SubmitUrlbatch -> HTTP ${res.status}`);
      } catch (err) { warn(`Bing WMT API error: ${err.message}`); }
    }
  }

  if (process.env.BAIDU_PUSH_TOKEN) {
    for (const batch of chunks(urlList, 2000)) {
      try {
        const res = await fetchWithTimeout(
          `http://data.zz.baidu.com/urls?site=${encodeURIComponent(ORIGIN)}&token=${encodeURIComponent(process.env.BAIDU_PUSH_TOKEN.trim())}`,
          { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: batch.join('\n') },
          25000
        );
        log(`Baidu active push -> HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      } catch (err) { warn(`Baidu push error: ${err.message}`); }
    }
  }

  // Optional extra RSS hub only if user runs their own PubSubHubbub-compatible hub:
  if (process.env.PUBSUBHUBBUB_URL) {
    try {
      const body = new URLSearchParams({ 'hub.mode': 'publish', 'hub.url': `${ORIGIN}/rss.xml` }).toString();
      const res = await fetchWithTimeout(process.env.PUBSUBHUBBUB_URL.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      }, 12000);
      log(`RSS hub ping -> HTTP ${res.status}`);
    } catch (err) {
      warn(`RSS hub ping skipped: ${err.message}`);
    }
  }
}

async function main() {
  const current = readCurrentSitemapUrls();
  let targets = [];

  if (ALL) {
    targets = current;
  } else if (getOpt('urls')) {
    targets = getOpt('urls').split(/[\s,]+/).filter(Boolean);
  } else if (getOpt('file')) {
    targets = fs.readFileSync(getOpt('file'), 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  } else {
    const state = readState();
    const known = new Set([...(state.notified || []), ...readHeadSitemapUrls()]);
    targets = current.filter((u) => !known.has(u));
  }

  // Normalize: keep http(s) URLs on our host (also allow non-sitemap URLs passed via --urls)
  targets = [...new Set(targets.map((u) => u.trim()).filter((u) => {
    try { return new URL(u).host === HOST; } catch { return false; }
  }))];

  if (!targets.length) {
    log('0 new URLs to notify. (Use --urls=<url,...> or --all to push specific URLs.)');
    return;
  }

  log(`${DRY ? '[DRY RUN] Would push' : 'Preparing to push'} ${targets.length} URL(s) on ${HOST}`);
  if (DRY) {
    targets.slice(0, 20).forEach((u) => console.log('  -', u));
    if (targets.length > 20) console.log(`  ... and ${targets.length - 20} more`);
    return;
  }

  const key = findKey();
  ensureLocalKeyFiles(key);
  const keyLocation = await verifyLiveKey(key);

  await submitIndexNow(key, keyLocation, targets);
  log(`IndexNow submission succeeded for ${targets.length} URL(s). Shared with Bing, Yandex, Seznam, Naver, Yep.`);

  const state = readState();
  const set = new Set([...(state.notified || []), ...targets]);
  writeState(set);

  await optionalPushers(targets);

  // Note for Google (printed once so operators know the real channel):
  if (targets.length <= 5) {
    log('Google note: sitemap.xml is already live; Google reads it automatically. For priority pages you can also click "Request Indexing" in Google Search Console URL Inspection.');
  }
  log('Done.');
}

main().catch((err) => {
  console.error('[notify-search ERROR]', err.message);
  process.exit(1);
});

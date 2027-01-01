import { jsonResponse, requireKv } from './_blogStore.js';

const SUPPORTED_TARGETS = new Set(['zh', 'es', 'fr', 'ja', 'ko', 'ar']);
const CACHE_PREFIX = 'trans_v3:';
const MAX_BATCH = 30;
const MAX_STRING_LEN = 2400;
const AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const AI_SUBBATCH = 6;
const AI_CONCURRENCY = 4;

const LANG_NAMES = { zh: 'Chinese (Simplified)', es: 'Spanish', fr: 'French', ja: 'Japanese', ko: 'Korean', ar: 'Arabic' };

const MEM_CACHE = new Map();
const IN_FLIGHT_AI = new Map(); // cacheKey -> Promise<string|null>
const MEM_CACHE_MAX = 2500;

function memGet(key) { return MEM_CACHE.get(key); }
function memSet(key, val) {
    if (MEM_CACHE.size >= MEM_CACHE_MAX) MEM_CACHE.delete(MEM_CACHE.keys().next().value);
    MEM_CACHE.set(key, val);
}

const EDGE_CACHE_BASE = 'https://trans-cache.13asrs.internal/v3/';

function edgeCacheRequest(cacheKey) {
    return new Request(EDGE_CACHE_BASE + encodeURIComponent(cacheKey), { method: 'GET' });
}

async function edgeCacheGet(cacheKey) {
    try {
        if (typeof caches === 'undefined' || !caches.default) return null;
        const res = await caches.default.match(edgeCacheRequest(cacheKey));
        if (!res || !res.ok) return null;
        const val = await res.text();
        return val && val.trim() ? val : null;
    } catch { return null; }
}

async function edgeCachePut(cacheKey, val) {
    try {
        if (typeof caches === 'undefined' || !caches.default || !val) return;
        const res = new Response(val, {
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'public, max-age=86400'
            }
        });
        await caches.default.put(edgeCacheRequest(cacheKey), res);
    } catch { /* Cache API optional */ }
}

function isOriginAllowed(request) {
    const origin = request.headers.get('Origin');
    if (!origin) return true;
    if (origin === 'https://13asrs.com' || origin === 'https://www.13asrs.com') return true;
    if (/^https:\/\/[a-z0-9-]+\.13asrs\.pages\.dev$/i.test(origin)) return true;
    if (/^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) return true;
    return false;
}

function shouldKeepOriginal(text) {
    const s = text.trim();
    if (!s || s.length < 2) return true;
    if (!/[A-Za-z]/.test(s)) return true;
    if (/^https?:\/\/\S+$/i.test(s) || /^www\./i.test(s)) return true;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return true;
    if (/^(?:[A-Z0-9]{1,6}(?:[-/][A-Z0-9]{1,6})?|[13][³3]\s?(?:ASRS|MACHINE)|13ASRS|13MACHINE|WhatsApp|YouTube|WeChat|LinkedIn|Facebook|Google|Instagram|TikTok)$/.test(s)) return true;
    if (/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}$/i.test(s)) return true;
    return false;
}

async function sha256Hex(str) {
    const bytes = new TextEncoder().encode(str);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function cleanResult(value, sourceText) {
    if (typeof value !== 'string') return null;
    const out = value.replace(/[\u200b\u200e\u200f]/g, '').trim();
    if (!out) return null;
    if (/^(?:PLEASE SELECT|INVALID|QUERY LENGTH LIMIT|MYMEMORY WARNING)/i.test(out)) return null;
    const norm = x => x.replace(/\s+/g, ' ').trim().toLowerCase();
    if (sourceText && sourceText.trim().includes(' ') && norm(out) === norm(sourceText)) return null;
    return out;
}

function buildSystemPrompt(target, single = false) {
    const langName = LANG_NAMES[target] || target;
    const extra = target === 'ar'
        ? 'Translate "Automation" as "الأتمتة" (never الذكاء الاصطناعي unless referring to AI). '
        : target === 'es' ? 'Translate "Automation" as "automatización". ' : '';
    const formatRule = single
        ? 'Output ONLY the translated text without quotes or explanations.'
        : 'Output ONLY a valid JSON array of translated strings with the exact same number of elements and order as the input JSON array. Do not include markdown fences or explanations.';
    const inputDesc = single ? '' : "in the user's JSON array ";
    return `You are a professional translator for an industrial automation, warehouse ASRS and packaging machinery manufacturer. Translate each English string ${inputDesc}into natural, accurate ${langName}. ${extra}Keep brand names (13ASRS, 13MACHINE, 1³ASRS, 1³MACHINE) and standalone technical acronyms (ASRS, WMS, WCS, AGV, AMR, RGV, PLC, CIP, UV, PE, PET, PP, OEE, ROI) unchanged. ${formatRule}`;
}

async function aiTranslateSingle(env, text, target) {
    try {
        const res = await env.AI.run(AI_MODEL, {
            messages: [
                { role: 'system', content: buildSystemPrompt(target, true) },
                { role: 'user', content: text }
            ],
            max_tokens: 1200
        });
        return cleanResult(res?.response, text);
    } catch { return null; }
}

async function aiTranslateSubbatch(env, texts, target) {
    if (texts.length === 1) return [await aiTranslateSingle(env, texts[0], target)];
    const promptChars = texts.join('').length;
    try {
        const res = await env.AI.run(AI_MODEL, {
            messages: [
                { role: 'system', content: buildSystemPrompt(target, false) },
                { role: 'user', content: JSON.stringify(texts) }
            ],
            max_tokens: Math.min(4096, Math.max(1024, Math.ceil(promptChars * 3)))
        });
        let raw = String(res?.response || '').trim();
        raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const sIdx = raw.indexOf('[');
        const eIdx = raw.lastIndexOf(']');
        if (sIdx !== -1 && eIdx > sIdx) raw = raw.slice(sIdx, eIdx + 1);
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === texts.length) {
            const cleaned = parsed.map((item, i) => cleanResult(item, texts[i]));
            if (cleaned.every(Boolean)) return cleaned;
            // Fill only the failed slots via half-split recursion (or single if size 1 handled by length check)
            const out = new Array(texts.length);
            const badIdx = [];
            for (let i = 0; i < texts.length; i++) {
                if (cleaned[i]) out[i] = cleaned[i]; else badIdx.push(i);
            }
            // Recursively translate just the failed subset, keeping order
            const subTrs = await aiTranslateSubset(env, badIdx.map(i => texts[i]), target);
            for (let k = 0; k < badIdx.length; k++) out[badIdx[k]] = subTrs[k];
            return out;
        }
    } catch { /* fall through to half-split */ }
    return aiTranslateSubset(env, texts, target);
}

async function aiTranslateSubset(env, texts, target) {
    if (texts.length === 1) return [await aiTranslateSingle(env, texts[0], target)];
    const mid = Math.floor(texts.length / 2);
    const [left, right] = await Promise.all([
        aiTranslateSubbatch(env, texts.slice(0, mid), target),
        aiTranslateSubbatch(env, texts.slice(mid), target)
    ]);
    return [...left, ...right];
}

async function translateWithAI(env, texts, target) {
    // Budget-based chunking: max 900 source chars or max 10 items per subbatch to prevent output truncation
    const subbatches = [];
    let cur = [], curChars = 0;
    for (const t of texts) {
        if (cur.length && (curChars + t.length > 900 || cur.length >= 10)) {
            subbatches.push(cur);
            cur = [];
            curChars = 0;
        }
        cur.push(t);
        curChars += t.length;
    }
    if (cur.length) subbatches.push(cur);

    const results = new Array(texts.length).fill(null);
    // Map back positions by tracking offsets sequentially
    let cursorPos = 0;
    const jobs = subbatches.map(items => {
        const startPos = cursorPos;
        cursorPos += items.length;
        return { startPos, items };
    });

    let jIdx = 0;
    const CONC = 3;
    async function worker() {
        while (jIdx < jobs.length) {
            const job = jobs[jIdx++];
            const trs = await aiTranslateSubbatch(env, job.items, target);
            for (let k = 0; k < job.items.length; k++) results[job.startPos + k] = trs?.[k] || null;
        }
    }
    await Promise.all(Array.from({ length: Math.min(CONC, jobs.length) || 1 }, worker));
    return results;
}

async function googleGtxQuick(text, target) {
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(5000) });
        if (!res.ok) return null;
        const data = await res.json();
        const tr = Array.isArray(data?.[0]) ? data[0].map(s => (s && s[0]) || '').join('') : null;
        return cleanResult(tr, text);
    } catch { return null; }
}

export async function onRequestGet() {
    return jsonResponse({ ok: true, service: '13asrs-i18n-translate', engine: 'workers-ai+kv', targets: [...SUPPORTED_TARGETS] });
}

export async function onRequestPost({ request, env }) {
    if (!isOriginAllowed(request)) return jsonResponse({ ok: false, error: 'Origin not allowed' }, 403);

    let body;
    try { body = await request.json(); } catch { return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400); }

    const target = String(body?.target || '').trim().toLowerCase();
    const texts = Array.isArray(body?.texts) ? body.texts : null;
    if (!texts) return jsonResponse({ ok: false, error: 'texts array is required' }, 400);
    if (target === 'en') return jsonResponse({ ok: true, target: 'en', translations: texts.map(t => String(t)) });
    if (!SUPPORTED_TARGETS.has(target)) return jsonResponse({ ok: false, error: 'Unsupported target language' }, 400);
    if (texts.length === 0) return jsonResponse({ ok: true, target, translations: [] });
    if (texts.length > MAX_BATCH) return jsonResponse({ ok: false, error: `Max ${MAX_BATCH} texts per request` }, 413);

    const kv = requireKv(env);
    const normalized = texts.map(t => String(t ?? ''));
    const trims = normalized.map(t => t.replace(/\s+/g, ' ').trim());
    const skipFlags = normalized.map((t, i) => shouldKeepOriginal(t) || trims[i].length > MAX_STRING_LEN);

    const hashKeys = await Promise.all(
        trims.map((t, i) => (!skipFlags[i] ? sha256Hex(`${target}|en|${t}`).then(h => `${CACHE_PREFIX}${h}`) : null))
    );

    const output = new Array(normalized.length);
    const todo = []; // { origIdx, src, key }

    // 1. Memory cache pass
    const kvCheck = [];
    for (let i = 0; i < normalized.length; i++) {
        if (skipFlags[i]) { output[i] = normalized[i]; continue; }
        const mk = hashKeys[i];
        const hit = mk ? memGet(mk) : undefined;
        if (hit !== undefined) {
            const lead = normalized[i].match(/^\s*/)?.[0] || '';
            const trail = normalized[i].match(/\s*$/)?.[0] || '';
            output[i] = lead + hit + trail;
        } else {
            kvCheck.push(i);
        }
    }

    // 2. Edge Cache API + KV cache pass (Edge Cache API avoids Cloudflare KV 60s negative-cache window)
    if (kvCheck.length) {
        const [edgeVals, kvVals] = await Promise.all([
            Promise.all(kvCheck.map(i => edgeCacheGet(hashKeys[i]))),
            Promise.all(kvCheck.map(i => kv.get(hashKeys[i])))
        ]);
        for (let k = 0; k < kvCheck.length; k++) {
            const i = kvCheck[k];
            const v = (edgeVals[k] && edgeVals[k].trim()) ? edgeVals[k] : kvVals[k];
            const lead = normalized[i].match(/^\s*/)?.[0] || '';
            const trail = normalized[i].match(/\s*$/)?.[0] || '';
            if (typeof v === 'string' && v) {
                memSet(hashKeys[i], v);
                if (!edgeVals[k]) edgeCachePut(hashKeys[i], v).catch(() => {});
                output[i] = lead + v + trail;
            } else {
                todo.push({ origIdx: i, src: trims[i], key: hashKeys[i] });
            }
        }
    }

    // 3. AI translation for misses with per-isolate in-flight promise dedup (plus KV persistence)
    if (todo.length) {
        const ownItems = [];

        for (let t = 0; t < todo.length; t++) {
            const { src, key } = todo[t];
            if (!IN_FLIGHT_AI.has(key)) {
                ownItems.push({ idxInTodo: t, src, key });
            }
        }

        // Translate owned items (grouped so we call translateWithAI once for efficiency)
        const ownerPromiseByKey = new Map();
        if (ownItems.length) {
            const groupPromise = (async () => {
                let aiResults = env.AI ? await translateWithAI(env, ownItems.map(o => o.src), target) : ownItems.map(() => null);
                const fbIdx = [];
                for (let k = 0; k < ownItems.length; k++) if (!aiResults[k]) fbIdx.push(k);
                if (fbIdx.length) {
                    let fc = 0;
                    await Promise.all(Array.from({ length: Math.min(3, fbIdx.length) }, async () => {
                        while (fc < fbIdx.length) {
                            const k = fbIdx[fc++];
                            aiResults[k] = await googleGtxQuick(ownItems[k].src, target);
                        }
                    }));
                }
                return aiResults;
            })();

            for (let k = 0; k < ownItems.length; k++) {
                const item = ownItems[k];
                const p = groupPromise.then(arr => arr[k]).finally(() => {
                    if (IN_FLIGHT_AI.get(item.key) === p) IN_FLIGHT_AI.delete(item.key);
                });
                IN_FLIGHT_AI.set(item.key, p);
                ownerPromiseByKey.set(k, p);
            }
        }

        // Collect results for all todo items (owners + shared waiters)
        const resultsByTodo = new Array(todo.length).fill(null);
        await Promise.all(todo.map(async (_, t) => {
            const { key } = todo[t];
            if (IN_FLIGHT_AI.has(key)) {
                try { resultsByTodo[t] = await IN_FLIGHT_AI.get(key); } catch { resultsByTodo[t] = null; }
            }
        }));

        const kvWrites = [];
        for (let t = 0; t < todo.length; t++) {
            const { origIdx, key } = todo[t];
            const tr = resultsByTodo[t];
            const lead = normalized[origIdx].match(/^\s*/)?.[0] || '';
            const trail = normalized[origIdx].match(/\s*$/)?.[0] || '';
            if (tr) {
                output[origIdx] = lead + tr + trail;
                memSet(key, tr);
                kvWrites.push(kv.put(key, tr).catch(() => {}));
                kvWrites.push(edgeCachePut(key, tr));
            } else {
                output[origIdx] = normalized[origIdx];
            }
        }
        for (let w = 0; w < kvWrites.length; w += 15) {
            await Promise.all(kvWrites.slice(w, w + 15));
        }
    }

    return jsonResponse({ ok: true, target, translations: output }, 200);
}

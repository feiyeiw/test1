#!/usr/bin/env node
/**
 * Fills content/i18n/main-page-translations.json with translations for the
 * main-site strings that are not already covered by translations-runtime.json.
 *
 * It calls the deployed /api/translate endpoint (Workers AI + KV cache), so it
 * needs network access. Existing entries are kept; only missing strings are
 * requested, which makes the script safe to re-run after page edits.
 *
 * Usage: node tools/translate-main-pages.js [--dry-run]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'content', 'i18n', 'main-page-translations.json');
const RUNTIME = path.join(ROOT, 'translations-runtime.json');
const API_URL = process.env.TRANSLATE_API_URL || 'https://13asrs.com/api/translate';
const LANGUAGES = ['zh', 'es', 'fr', 'ja', 'ko', 'ar'];
const BATCH_SIZE = 6;
const MAX_ATTEMPTS = 3;
const REQUEST_DELAY_MS = 120;

const PAGES = [
  'index.html',
  'about.html',
  'solutions.html',
  'industries.html',
  'case-studies.html',
  'blog.html',
  'contact.html',
  'asrs-cost.html',
  'search.html',
];

const EXTRA_STRINGS = [
  'Article titles and summaries are shown in English.',
  'The search index covers the English articles and pages.',
  'Search',
  'Search the site',
  'Type at least 2 characters to search.',
  'Searching…',
  'Popular searches',
  'All results',
  'Case studies',
  'Case Study',
  'Blog',
  'Pages',
  'Page',
  'No matches for',
  'See all',
  'results for',
  'Showing',
  'of',
  'projects',
  'articles',
  'Previous',
  'Next',
  'Get a Quote',
  'Send Your Project Brief',
  'Menu',
];

const LANGUAGE_NAMES = new Set(['English', 'Chinese', 'Spanish', 'French', 'Japanese', 'Korean', 'Arabic']);

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&#39;': "'", '&quot;': '"', '&ndash;': '-', '&mdash;': '-',
  '&deg;': '°', '&copy;': '©', '&lsaquo;': '‹', '&rsaquo;': '›', '&hellip;': '…',
  '&eacute;': 'é', '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”',
  '&middot;': '·', '&bull;': '•',
};

function decodeEntities(value) {
  return String(value).replace(/&[a-z]+;|&#\d+;/gi, match => ENTITIES[match.toLowerCase()] || match);
}

function normalize(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function stripSkippedRegions(html) {
  // Elements marked data-i18n-skip="true" are English-only by design (card keywords,
  // long-tail lines, article titles and summaries on listing pages).
  return html.replace(/<([a-z0-9]+)\b[^>]*\bdata-i18n-skip=(["'])true\2[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}

function extractVisibleStrings(html) {
  const withoutScripts = stripSkippedRegions(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const text = decodeEntities(withoutScripts.replace(/<[^>]+>/g, '\n'));
  return text.split('\n').map(normalize).filter(Boolean);
}

const TRANSLATABLE_META = new Set(['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description']);
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'aria-label', 'alt', 'title'];

function extractMetaStrings(html) {
  const values = [];
  const metaRe = /<meta\s+[^>]*>/gi;
  let match;
  while ((match = metaRe.exec(html))) {
    const tag = match[0];
    const nameMatch = /(?:name|property)=["']([^"']+)["']/i.exec(tag);
    const contentMatch = /content=["']([^"']+)["']/i.exec(tag);
    if (!nameMatch || !contentMatch) continue;
    if (!TRANSLATABLE_META.has(nameMatch[1].toLowerCase())) continue;
    values.push(contentMatch[1]);
  }
  return values;
}

function extractAttributeStrings(html) {
  const stripped = html.replace(/<(script|style|code|pre|textarea)\b[\s\S]*?<\/\1>/gi, '');
  const values = [];
  const attrRe = new RegExp(`\\s(?:${TRANSLATABLE_ATTRIBUTES.join('|')})=["']([^"']+)["']`, 'gi');
  let match;
  while ((match = attrRe.exec(stripped))) values.push(match[1]);
  return values;
}

function collectPageStrings() {
  const strings = new Set();

  for (const page of PAGES) {
    const file = path.join(ROOT, page);
    if (!fs.existsSync(file)) continue;
    const html = fs.readFileSync(file, 'utf8');
    const values = [
      ...extractVisibleStrings(html),
      ...extractMetaStrings(html),
      ...extractAttributeStrings(html),
    ];
    for (const value of values) {
      if (value.length < 2) continue;
      if (!/[A-Za-z]/.test(value)) continue;
      if (/^https?:\/\//i.test(value)) continue;
      if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) continue;
      if (/^13(ASRS|MACHINE)$/i.test(value)) continue;
      if (LANGUAGE_NAMES.has(value)) continue;
      strings.add(value);
    }
  }

  for (const value of EXTRA_STRINGS) strings.add(value);
  return [...strings];
}

function loadRuntimeStrings() {
  if (!fs.existsSync(RUNTIME)) return new Set();
  const data = JSON.parse(fs.readFileSync(RUNTIME, 'utf8'));
  return new Set((data.strings || []).map(normalize));
}

function loadExisting() {
  if (!fs.existsSync(OUTPUT)) return {};
  try {
    return JSON.parse(fs.readFileSync(OUTPUT, 'utf8'));
  } catch {
    return {};
  }
}

async function translateBatch(texts, target) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://13asrs.com' },
    body: JSON.stringify({ target, texts }),
  });

  if (!response.ok) {
    throw new Error(`${target}: HTTP ${response.status} ${await response.text().catch(() => '')}`);
  }

  const data = await response.json();
  if (!data || !data.ok || !Array.isArray(data.translations)) {
    throw new Error(`${target}: unexpected response ${JSON.stringify(data).slice(0, 200)}`);
  }
  if (data.translations.length !== texts.length) {
    throw new Error(`${target}: expected ${texts.length} translations, got ${data.translations.length}`);
  }
  return data.translations;
}

// Technical acronyms and true cognates stay identical in every language.
const KEEP_AS_IS = new Set([
  'ASRS', 'AGV', 'AMR', 'ACR', 'RGV', 'WMS', 'WES', 'WCS', 'MES', 'ERP', 'PLC', 'SCADA',
  'WMS/WES', 'WMS/WCS', 'ASRS/AGV', 'AGV/AMR', '13ASRS', '13MACHINE',
]);
const KEEP_AS_IS_BY_LANG = {
  fr: new Set(['Pages', 'Page', 'articles', 'Blog', 'Contact']),
  es: new Set(['Blog', 'Contacto']),
  de: new Set(['Blog', 'Kontakt']),
};

function isMissing(entry, lang, source) {
  const value = entry && entry[lang];
  if (!value) return true;
  // The API falls back to the English source when translation fails; treat that as missing.
  if (normalize(value) !== normalize(source)) return false;
  if (KEEP_AS_IS.has(source)) return false;
  if (KEEP_AS_IS_BY_LANG[lang] && KEEP_AS_IS_BY_LANG[lang].has(source)) return false;
  return true;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const runtimeStrings = loadRuntimeStrings();
  const existing = loadExisting();
  const allStrings = collectPageStrings();

  const missing = allStrings.filter(value => {
    if (runtimeStrings.has(value)) return false;
    const entry = existing[value];
    if (!entry) return true;
    return LANGUAGES.some(lang => isMissing(entry, lang, value));
  });

  console.log(`Page strings: ${allStrings.length} | runtime dictionary: ${runtimeStrings.size} | to translate: ${missing.length}`);

  if (dryRun) {
    missing.slice(0, 40).forEach(value => console.log('  •', value.slice(0, 110)));
    return;
  }

  if (!missing.length) {
    console.log('Nothing to translate.');
    return;
  }

  const result = { ...existing };
  let failures = 0;

  for (const lang of LANGUAGES) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const pending = missing.filter(value => isMissing(result[value], lang, value));
      if (!pending.length) break;

      for (let index = 0; index < pending.length; index += BATCH_SIZE) {
        const batch = pending.slice(index, index + BATCH_SIZE);
        try {
          const translations = await translateBatch(batch, lang);
          batch.forEach((source, position) => {
            const translated = normalize(translations[position]);
            if (!translated) return;
            result[source] = { ...(result[source] || {}), [lang]: translated };
          });
        } catch (error) {
          failures += 1;
          console.warn(`  ${lang} batch failed: ${error.message}`);
        }
        await sleep(REQUEST_DELAY_MS);
      }

      const stillMissing = missing.filter(value => isMissing(result[value], lang, value)).length;
      console.log(`  ${lang}: attempt ${attempt} done, ${stillMissing} still untranslated`);
      if (!stillMissing) break;
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  const complete = Object.values(result).filter(entry => LANGUAGES.every(lang => entry[lang])).length;
  console.log(`Saved ${Object.keys(result).length} entries (${complete} complete) to ${path.relative(ROOT, OUTPUT)}`);
  if (failures) console.warn(`${failures} request(s) failed — re-run the script to fill the gaps.`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});

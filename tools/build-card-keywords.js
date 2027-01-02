#!/usr/bin/env node
/**
 * Builds content/static-posts/card-keywords.json — the keyword data shown on
 * blog and case cards.
 *
 * Why a sidecar file: the generated post JSON feeds the article renderer, the
 * search index and the JSON-LD. Card keywords are display-only, so they live in
 * their own file instead of mutating 212 source posts.
 *
 * Rules (deterministic, no invented facts — every phrase comes from the post's
 * own keywords, technology list, equipment list or taxonomy labels):
 *   keywords : existing post keywords when present, otherwise the post's own
 *              technology/equipment names and taxonomy labels.
 *   longTail : the primary keyword combined with the post's own industry or
 *              blog-category qualifier, never repeating words already in it.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRAFT_DIR = path.join(ROOT, 'content', 'static-posts', 'generated');
const OUTPUT = path.join(ROOT, 'content', 'static-posts', 'card-keywords.json');

const STOP_LEAD = new Set([
  'the', 'a', 'an', 'how', 'what', 'why', 'when', 'where', 'which', 'does', 'do', 'is', 'are', 'can',
  'should', 'will', 'must', 'to', 'of', 'in', 'on', 'for', 'with', 'and', 'or', 'vs', 'versus',
  'your', 'our', 'their', 'this', 'these', 'those', 'that', 'top', 'best', 'common', 'key',
  'complete', 'ultimate', 'practical', 'real', 'important', 'main', 'major', 'new', 'modern',
  'comparison', 'comparing', 'put', 'placing', 'typical', 'several', 'many',
  'each', 'every', 'both', 'such', 'same', 'other', 'another',
]);
const STOP_TRAIL = new Set([
  'the', 'a', 'an', 'and', 'or', 'for', 'in', 'on', 'with', 'to', 'of', 'at', 'from', 'by', 'that',
  'which', 'how', 'why', 'what', 'when', 'does', 'do', 'is', 'are', 'your', 'our', 'their', 'this',
  'these', 'those', 'its', 'it', 'as', 'into', 'over', 'under', 'than',
]);
const TITLE_VERBS = new Set([
  'power', 'powers', 'replace', 'replaces', 'improve', 'improves', 'reduce', 'reduces', 'build',
  'builds', 'create', 'creates', 'make', 'makes', 'need', 'needed', 'choose', 'choosing', 'compare',
  'comparing', 'understand', 'understanding', 'learn', 'avoid', 'avoiding', 'prevent', 'preventing',
  'optimize', 'optimizing', 'use', 'using', 'work', 'works', 'help', 'helps', 'solve', 'solves',
  'face', 'facing', 'handle', 'handling', 'move', 'moving', 'transport', 'transporting', 'modernize',
  'upgrade', 'upgrading', 'design', 'designing', 'plan', 'planning', 'run', 'running', 'cut', 'cutting',
  'eliminate', 'eliminating', 'coordinate', 'coordinated', 'actually', 'better', 'faster',
]);
const PHRASE_VERBS = new Set([
  'put', 'place', 'placed', 'enable', 'enables', 'connect', 'connects', 'involve', 'involves',
  'include', 'includes', 'require', 'requires', 'allow', 'allows', 'provide', 'provides', 'mean',
  'means', 'show', 'shows', 'state', 'states', 'use', 'uses', 'using', 'make', 'makes', 'made',
  'get', 'gets', 'keep', 'keeps', 'let', 'lets', 'help', 'helps', 'give', 'gives', 'take', 'takes',
  'come', 'comes', 'go', 'goes', 'work', 'works', 'run', 'runs', 'move', 'moves', 'turn', 'turns',
  'apply', 'applies', 'carry', 'carries', 'hold', 'holds', 'support', 'supports', 'serve', 'serves',
  'ensure', 'ensures', 'create', 'creates', 'produce', 'produces', 'deliver', 'delivers',
  'handle', 'handles', 'manage', 'manages', 'control', 'controls', 'operate', 'operates',
  'reduce', 'reduces', 'improve', 'improves', 'increase', 'increases', 'avoid', 'avoids',
]);
const WEAK_WORDS = new Set([
  'case', 'cases', 'study', 'studies', 'guide', 'guides', 'explained', 'overview', 'introduction',
  'article', 'blog', 'post', 'video', 'youtube', 'project', 'projects', 'solution', 'solutions',
  'system', 'systems', 'automation', 'automated', 'industrial', 'industry', 'company', 'companies',
  'manufacturer', 'manufacturers', 'factory', 'factories', 'warehouse', 'warehouses', 'line', 'lines',
]);

const CATEGORY_SUFFIX = [
  [/buyer guide/i, 'buying guide'],
  [/design guide/i, 'design guide'],
  [/cost|roi/i, 'cost breakdown'],
  [/troubleshoot/i, 'troubleshooting'],
  [/best practice/i, 'best practices'],
  [/trend/i, 'trends'],
  [/compliance|safety/i, 'safety requirements'],
  [/technology insight/i, 'technology overview'],
  [/case insight/i, 'project insights'],
  [/industry application/i, 'industry applications'],
  [/project planning/i, 'project planning'],
  [/productivity/i, 'productivity improvement'],
  [/sustainability|energy/i, 'energy saving'],
  [/solution/i, 'solution overview'],
];

function normalizeText(value) {
  return String(value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(value) {
  return normalizeText(value)
    .replace(/[?!.:;()[\]"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function cleanPhrase(phrase) {
  const list = words(phrase).filter(word => !/^\d[\d,.%+-]*$/.test(word));
  while (list.length && STOP_LEAD.has(list[0].toLowerCase())) list.shift();
  while (list.length && STOP_TRAIL.has(list[list.length - 1].toLowerCase())) list.pop();
  // Drop a trailing verb so "standardized storage bins enable" becomes a noun phrase.
  while (list.length && PHRASE_VERBS.has(list[list.length - 1].toLowerCase())) list.pop();
  return list.join(' ').trim();
}

function isUsefulPhrase(phrase, { minWords = 2, maxWords = 5 } = {}) {
  if (!phrase) return false;
  const list = phrase.split(' ');
  if (list.length < minWords || list.length > maxWords) return false;
  if (phrase.length < 6 || phrase.length > 46) return false;
  const lower = list.map(word => word.toLowerCase());
  if (lower.every(word => WEAK_WORDS.has(word))) return false;
  if (lower.some(word => TITLE_VERBS.has(word) || PHRASE_VERBS.has(word))) return false;
  return true;
}

function technologyLabels(post) {
  const out = [];
  for (const entry of Array.isArray(post.technology) ? post.technology : []) {
    const text = normalizeText(entry);
    const head = text.split(/[:：]/, 1)[0].trim();
    if (!head || head === text) continue;
    if (head && isUsefulPhrase(cleanPhrase(head))) out.push(cleanPhrase(head));
  }
  return out;
}

function equipmentNames(post) {
  const out = [];
  for (const entry of Array.isArray(post.equipmentList) ? post.equipmentList : []) {
    const text = normalizeText(entry).replace(/[.:;：]+$/, '');
    if (!text || /[:：]/.test(text)) continue;
    const cleaned = cleanPhrase(text);
    if (isUsefulPhrase(cleaned, { minWords: 2, maxWords: 4 })) out.push(cleaned);
  }
  return out;
}

function shortLabel(value) {
  const text = normalizeText(value);
  if (!text) return '';
  if (/^all (solutions|industries|applications)$/i.test(text)) return '';
  if (/^(other|automation project)$/i.test(text)) return '';
  if (text.includes('/')) {
    const [head, tail] = text.split('/').map(part => part.trim());
    const short = head.split(' ').length <= 3 ? head : tail;
    return cleanPhrase(short);
  }
  const cleaned = cleanPhrase(text);
  return cleaned.split(' ').length <= 4 ? cleaned : cleanPhrase(cleaned.split(' ').slice(0, 4).join(' '));
}

function titleFallback(post) {
  const title = normalizeText(post.title || '');
  const segments = title.split(/[:|?]| - | — | – /).map(cleanPhrase).filter(Boolean);
  for (const segment of segments) {
    const list = segment.split(' ').filter(word => !TITLE_VERBS.has(word.toLowerCase()));
    const candidate = cleanPhrase(list.slice(0, 3).join(' '));
    if (isUsefulPhrase(candidate, { minWords: 2, maxWords: 3 })) return candidate;
  }
  return '';
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const value of list) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function buildKeywords(post) {
  const existing = (Array.isArray(post.keywords) ? post.keywords : [])
    .map(normalizeText)
    .filter(value => value && value.length <= 46);

  if (existing.length >= 2) return dedupe(existing).slice(0, 4);

  const derived = dedupe([
    ...existing,
    ...technologyLabels(post),
    ...equipmentNames(post),
    shortLabel(post.functionLabel),
    shortLabel(post.applicationLabel),
    shortLabel(post.industryLabel),
    shortLabel(post.solutionLabel),
  ].filter(Boolean).filter(value => value.length <= 46));

  if (derived.length < 2) {
    const fallback = titleFallback(post);
    if (fallback) derived.push(fallback);
  }

  return dedupe(derived).slice(0, 4);
}

function categorySuffix(post) {
  if (post.contentType === 'case') return 'case study';
  const label = `${post.blogCategoryLabel || ''} ${post.category || ''}`;
  for (const [pattern, suffix] of CATEGORY_SUFFIX) {
    if (pattern.test(label)) return suffix;
  }
  return 'guide';
}

function overlaps(a, b) {
  const setA = new Set(words(a).map(word => word.toLowerCase()));
  return words(b).some(word => setA.has(word.toLowerCase()));
}

function buildLongTail(post, keywords) {
  const primary = keywords[0];
  if (!primary) return [];
  const phrases = [];

  const industry = normalizeText(post.industryLabel).replace(/\s*\/\s*/g, ' and ');
  if (industry && !/^all industries$/i.test(industry) && !overlaps(primary, industry)) {
    phrases.push(`${primary} for ${industry}`);
  }

  const application = normalizeText(post.applicationLabel);
  if (!phrases.length && application && !/^(other|all applications)$/i.test(application) && !overlaps(primary, application)) {
    phrases.push(`${primary} ${application.toLowerCase()}`);
  }

  const suffix = categorySuffix(post);
  if (!overlaps(primary, suffix)) phrases.push(`${primary} ${suffix}`);

  return dedupe(phrases)
    .map(value => value.replace(/\s+/g, ' ').trim())
    .filter(value => value.length <= 70)
    .slice(0, 2);
}

function main() {
  if (!fs.existsSync(DRAFT_DIR)) {
    console.error(`Missing ${DRAFT_DIR}`);
    process.exit(1);
  }

  const files = fs.readdirSync(DRAFT_DIR).filter(name => name.endsWith('.json'));
  const result = {};
  let derivedKeywords = 0;

  for (const name of files) {
    let post;
    try {
      post = JSON.parse(fs.readFileSync(path.join(DRAFT_DIR, name), 'utf8').replace(/^\uFEFF/, ''));
    } catch (error) {
      console.warn(`Skipping ${name}: ${error.message}`);
      continue;
    }
    const slug = post.urlSlug || name.replace(/\.json$/, '');
    const keywords = buildKeywords(post);
    const longTail = buildLongTail(post, keywords);
    if (!post.keywords || !post.keywords.length) derivedKeywords += 1;
    result[slug] = { keywords, longTail };
  }

  fs.writeFileSync(OUTPUT, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  const empty = Object.values(result).filter(entry => !entry.keywords.length).length;
  console.log(`Card keywords written for ${Object.keys(result).length} posts (${derivedKeywords} derived, ${empty} without keywords) -> ${path.relative(ROOT, OUTPUT)}`);
}

main();

#!/usr/bin/env node
/**
 * Generates static language versions of the main site pages.
 *
 *   /es/  /fr/  /ja/  /ko/  /ar/  /zh/   (each with index.html + <page>.html)
 *
 * Text comes from translations-runtime.json plus
 * content/i18n/main-page-translations.json, so the pages are translated at
 * build time and never need the runtime translation API.
 *
 * The English sources also receive the hreflang block, so every language
 * version is discoverable and self-referencing.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE_ORIGIN = 'https://13asrs.com';
const LANGUAGES = ['zh', 'es', 'fr', 'ja', 'ko', 'ar'];
const RTL_LANGUAGES = new Set(['ar']);

const PAGES = [
  { file: 'index.html', url: '/' },
  { file: 'about.html', url: '/about' },
  { file: 'solutions.html', url: '/solutions' },
  { file: 'industries.html', url: '/industries' },
  { file: 'case-studies.html', url: '/case-studies' },
  { file: 'blog.html', url: '/blog' },
  { file: 'contact.html', url: '/contact' },
  { file: 'asrs-cost.html', url: '/asrs-cost' },
  { file: 'search.html', url: '/search' },
];

const MAIN_PAGE_SLUGS = new Set(PAGES.map(page => (page.url === '/' ? '' : page.url.replace(/^\//, ''))));

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);
const SKIP_TAGS = new Set(['script', 'style', 'code', 'pre', 'textarea']);

const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'aria-label', 'alt', 'title'];
const TRANSLATABLE_META = new Set(['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description']);

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&#39;': "'", '&quot;': '"', '&apos;': "'",
  '&ndash;': '–', '&mdash;': '—', '&deg;': '°', '&copy;': '©',
  '&lsaquo;': '‹', '&rsaquo;': '›', '&hellip;': '…', '&eacute;': 'é',
  '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”',
  '&middot;': '·', '&bull;': '•',
};

const RUNTIME_LABELS = [
  'Previous', 'Next', 'Showing', 'of', 'projects', 'articles',
  'Search', 'Search the site', 'Type at least 2 characters to search.',
  'No matches for', 'See all', 'results for', 'All results', 'Case studies',
  'Blog', 'Pages', 'Case Study', 'Page', 'Popular searches', 'Searching…', 'Menu',
  'Article titles and summaries are shown in English.',
];

function normalize(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function decodeEntities(value) {
  return String(value || '').replace(/&[a-z]+;|&#\d+;/gi, match => ENTITIES[match.toLowerCase()] || match);
}

function escapeText(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttribute(value) {
  return escapeText(value).replace(/"/g, '&quot;');
}

function loadDictionary() {
  const map = new Map();

  const runtimePath = path.join(ROOT, 'translations-runtime.json');
  if (fs.existsSync(runtimePath)) {
    const runtime = JSON.parse(fs.readFileSync(runtimePath, 'utf8'));
    const strings = runtime.strings || [];
    for (const lang of LANGUAGES) {
      const values = runtime[lang] || [];
      strings.forEach((source, index) => {
        const key = normalize(source);
        const translated = normalize(values[index]);
        if (!key || !translated) return;
        const entry = map.get(key) || {};
        entry[lang] = translated;
        map.set(key, entry);
      });
    }
  }

  const extraPath = path.join(ROOT, 'content', 'i18n', 'main-page-translations.json');
  if (fs.existsSync(extraPath)) {
    const extra = JSON.parse(fs.readFileSync(extraPath, 'utf8'));
    for (const [source, languages] of Object.entries(extra)) {
      const key = normalize(source);
      if (!key) continue;
      const entry = map.get(key) || {};
      for (const lang of LANGUAGES) {
        const translated = normalize(languages && languages[lang]);
        if (translated) entry[lang] = translated;
      }
      map.set(key, entry);
    }
  }

  return map;
}

function lookup(dictionary, source, lang) {
  const key = normalize(decodeEntities(source));
  if (!key) return '';
  const entry = dictionary.get(key);
  if (!entry) return '';
  const translated = entry[lang];
  if (!translated) return '';
  // Never "translate" a string into itself.
  if (normalize(translated) === key) return '';
  return translated;
}

function isMainPagePath(pathname) {
  const clean = String(pathname || '/').replace(/^\/+|\/+$/g, '');
  if (clean.includes('/')) return false;
  return MAIN_PAGE_SLUGS.has(clean);
}

function splitQueryHash(value) {
  const index = value.search(/[?#]/);
  if (index === -1) return [value, ''];
  return [value.slice(0, index), value.slice(index)];
}

function rewriteUrl(value, context) {
  const raw = String(value || '').trim();
  if (!raw) return value;
  if (/^(https?:|mailto:|tel:|data:|javascript:|#|\/\/)/i.test(raw)) return value;

  const [pathname, rest] = splitQueryHash(raw);

  if (pathname.startsWith('/')) {
    if (!isMainPagePath(pathname)) return value;
    const suffix = pathname === '/' ? '/' : pathname;
    return `${context.langPrefix}${suffix}${rest}`;
  }

  // Relative reference: the page now lives one directory deeper.
  if (/\.html?$/i.test(pathname)) {
    const slug = pathname.replace(/\.html?$/i, '');
    const url = slug === 'index' ? '/' : `/${slug}`;
    if (isMainPagePath(url)) {
      return `${context.langPrefix}${url === '/' ? '/' : url}${rest}`;
    }
    return `${url}${rest}`;
  }

  return `/${raw}`;
}

function processTag(tag, context) {
  let output = tag;
  const dictionary = context.dictionary;
  const lang = context.lang;

  if (/^<html\b/i.test(output)) {
    output = output.replace(/\blang=(["'])[^"']*\1/i, `lang="${lang}"`);
    if (RTL_LANGUAGES.has(lang) && !/\bdir=/i.test(output)) {
      output = output.replace(/^<html\b/i, '<html dir="rtl"');
    }
    if (!RTL_LANGUAGES.has(lang)) {
      output = output.replace(/\sdir=(["'])rtl\1/i, '');
    }
    return output;
  }

  for (const attribute of TRANSLATABLE_ATTRIBUTES) {
    const pattern = new RegExp(`(\\s${attribute}=)(["'])([\\s\\S]*?)\\2`, 'i');
    output = output.replace(pattern, (match, prefix, quote, value) => {
      const translated = lookup(dictionary, value, lang);
      return translated ? `${prefix}${quote}${escapeAttribute(translated)}${quote}` : match;
    });
  }

  if (/^<meta\b/i.test(output)) {
    const keyMatch = /\b(?:name|property)=(["'])([^"']+)\1/i.exec(output);
    const key = keyMatch ? keyMatch[2].toLowerCase() : '';
    if (TRANSLATABLE_META.has(key)) {
      output = output.replace(/(\scontent=)(["'])([\s\S]*?)\2/i, (match, prefix, quote, value) => {
        const translated = lookup(dictionary, value, lang);
        return translated ? `${prefix}${quote}${escapeAttribute(translated)}${quote}` : match;
      });
    }
    if (key === 'og:url') {
      output = output.replace(/(\scontent=)(["'])([\s\S]*?)\2/i, (match, prefix, quote) => `${prefix}${quote}${context.canonical}${quote}`);
    }
  }

  if (/^<link\b/i.test(output) && /\brel=(["'])canonical\1/i.test(output)) {
    output = output.replace(/(\shref=)(["'])([\s\S]*?)\2/i, (match, prefix, quote) => `${prefix}${quote}${context.canonical}${quote}`);
  }

  output = output.replace(/(\s(?:href|src)=)(["'])([^"']*)\2/gi, (match, prefix, quote, value) => {
    const rewritten = rewriteUrl(value, context);
    return rewritten === value ? match : `${prefix}${quote}${rewritten}${quote}`;
  });

  return output;
}

function translateText(text, context) {
  if (!text || !/[A-Za-z]/.test(text)) return text;
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  const core = text.slice(lead.length, text.length - trail.length);
  if (!core) return text;
  const translated = lookup(context.dictionary, core, context.lang);
  if (!translated) return text;
  return lead + escapeText(translated) + trail;
}

function translateHtml(html, context) {
  const tokens = html.split(/(<[^>]+>)/g);
  const output = [];
  let skipTag = null;
  let skipDepth = 0;

  for (const token of tokens) {
    if (!token) continue;

    if (token.startsWith('<')) {
      const isClosing = /^<\//.test(token);
      const nameMatch = /^<\/?([a-zA-Z0-9-]+)/.exec(token);
      const name = nameMatch ? nameMatch[1].toLowerCase() : '';
      const isSelfClosing = /\/>$/.test(token) || VOID_TAGS.has(name);

      if (skipTag) {
        if (name === skipTag) {
          if (isClosing) {
            skipDepth -= 1;
            if (skipDepth <= 0) skipTag = null;
          } else if (!isSelfClosing) {
            skipDepth += 1;
          }
        }
        output.push(token);
        continue;
      }

      const startsSkipRegion = !isClosing && !isSelfClosing && (
        SKIP_TAGS.has(name) ||
        /\bdata-i18n-skip=(["'])true\1/i.test(token) ||
        /\bid=(["'])lang-select\1/i.test(token)
      );

      if (startsSkipRegion) {
        skipTag = name;
        skipDepth = 1;
        // Attributes of the opening tag still need URL rewriting (e.g. <script src="utils.js">).
        output.push(processTag(token, context));
        continue;
      }

      output.push(processTag(token, context));
      continue;
    }

    output.push(skipTag ? token : translateText(token, context));
  }

  return output.join('');
}

function untranslatedShare(englishHtml, dictionary, lang) {
  const withoutScripts = englishHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  const nodes = [...withoutScripts.matchAll(/>([^<]+)</g)].map(match => normalize(decodeEntities(match[1])));
  let total = 0;
  let missing = 0;
  for (const node of nodes) {
    if (!node || !/[A-Za-z]{2,}/.test(node)) continue;
    total += node.length;
    if (!lookup(dictionary, node, lang)) missing += node.length;
  }
  return total === 0 ? 0 : missing / total;
}

function buildHreflangBlock(url) {
  const entries = [['en', url], ...LANGUAGES.map(lang => [lang, `/${lang}${url}`])];
  const links = entries
    .map(([hreflang, pathname]) => `    <link rel="alternate" hreflang="${hreflang}" href="${SITE_ORIGIN}${pathname}">`)
    .join('\n');
  return `    <!-- i18n:hreflang -->\n${links}\n    <link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${url}">\n    <!-- /i18n:hreflang -->`;
}

function injectHreflang(html, url) {
  const block = buildHreflangBlock(url);
  if (/<!-- i18n:hreflang -->/.test(html)) {
    return html.replace(/    <!-- i18n:hreflang -->[\s\S]*?<!-- \/i18n:hreflang -->/, block);
  }
  if (!/<\/head>/i.test(html)) return html;
  return html.replace(/<\/head>/i, `${block}\n</head>`);
}

function insertBeforeElement(html, elementId, markup) {
  const index = html.indexOf(`id="${elementId}"`);
  if (index === -1) return html;
  const tagStart = html.lastIndexOf('<', index);
  if (tagStart === -1) return html;
  return html.slice(0, tagStart) + markup + html.slice(tagStart);
}

function buildLabelScript(dictionary, lang) {
  const labels = {};
  for (const key of RUNTIME_LABELS) {
    const translated = lookup(dictionary, key, lang);
    labels[key] = translated || key;
  }
  return `<script>window.SITE_LABELS=${JSON.stringify(labels).replace(/</g, '\\u003c')};</script>`;
}

function main() {
  const dictionary = loadDictionary();
  let written = 0;
  let englishUpdated = 0;

  for (const page of PAGES) {
    const sourcePath = path.join(ROOT, page.file);
    if (!fs.existsSync(sourcePath)) {
      console.warn(`Skipping missing page: ${page.file}`);
      continue;
    }

    const englishHtml = fs.readFileSync(sourcePath, 'utf8');

    // 1) English source gets the hreflang block (idempotent).
    const englishWithHreflang = injectHreflang(englishHtml, page.url);
    if (englishWithHreflang !== englishHtml) {
      fs.writeFileSync(sourcePath, englishWithHreflang, 'utf8');
      englishUpdated += 1;
    }

    // 2) Language versions.
    for (const lang of LANGUAGES) {
      const suffix = page.url === '/' ? '/' : page.url;
      const context = {
        lang,
        langPrefix: `/${lang}`,
        canonical: `${SITE_ORIGIN}/${lang}${suffix}`,
        dictionary,
      };

      let html = translateHtml(englishWithHreflang, context);
      html = injectHreflang(html, page.url);

      // A page whose copy has no reviewed translation must say so instead of
      // pretending to be a localized page.
      if (untranslatedShare(englishWithHreflang, dictionary, lang) > 0.25) {
        const notice = lookup(dictionary, "This page is being updated. The content below is shown in English until the translation has been reviewed.", lang)
          || "This page is being updated. The content below is shown in English until the translation has been reviewed.";
        const linkLabel = lookup(dictionary, "View the English version", lang) || "View the English version";
        const englishUrl = page.url === "/" ? "/" : page.url;
        const noticeMarkup = `<p class="i18n-note"><span>${escapeText(notice)}</span> <a href="${englishUrl}">${escapeText(linkLabel)}</a></p>\n`;
        html = html.replace(/<main([^>]*)>/i, (match, attrs) => `${match}\n${noticeMarkup}`);
      }

      const note = lookup(dictionary, 'Article titles and summaries are shown in English.', lang)
        || 'Article titles and summaries are shown in English.';

      if (page.file === 'blog.html') {
        html = insertBeforeElement(html, 'blogFeaturedContainer', `<p class="i18n-note">${escapeText(note)}</p>\n`);
      }
      if (page.file === 'case-studies.html') {
        html = insertBeforeElement(html, 'caseGrid', `<p class="i18n-note">${escapeText(note)}</p>\n`);
      }

      html = html.replace(/<\/body>/i, `    ${buildLabelScript(dictionary, lang)}\n</body>`);

      const outputPath = path.join(ROOT, lang, page.file);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, html, 'utf8');
      written += 1;
    }
  }

  console.log(`Language pages written: ${written} | English pages updated with hreflang: ${englishUpdated}`);
}

main();

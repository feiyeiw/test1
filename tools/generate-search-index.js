#!/usr/bin/env node
/**
 * Builds search-index.json: a compact, client-side search index covering every
 * published article plus the main site pages.
 *
 * The index is fetched on demand (first search interaction), so it can afford
 * full body text while staying small enough to gzip well.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const POST_DIR = path.join(ROOT, 'content', 'static-posts', 'generated');
const OUTPUT = path.join(ROOT, 'search-index.json');
const BODY_CHAR_LIMIT = 5000;
const PAGE_BODY_LIMIT = 3000;

const MAIN_PAGES = [
  { url: '/', file: 'index.html', title: '13ASRS | Industrial Automation & Smart Factory Solutions' },
  { url: '/solutions', file: 'solutions.html', title: 'Solutions | ASRS, Smart Factory & Industrial Machinery' },
  { url: '/industries', file: 'industries.html', title: 'Industry Automation Solutions' },
  { url: '/case-studies', file: 'case-studies.html', title: 'Automation Case Studies by Industry & System' },
  { url: '/blog', file: 'blog.html', title: 'Blog | ASRS, Smart Factory & Automation Insights' },
  { url: '/about', file: 'about.html', title: 'About 13ASRS' },
  { url: '/contact', file: 'contact.html', title: 'Contact 13ASRS | Request Project Consultation' },
  { url: '/asrs-cost', file: 'asrs-cost.html', title: 'ASRS Project Cost Consultation' },
  // Standalone business and legal pages added in the 2027-01-02 revision.
  { url: '/asrs/', file: 'asrs/index.html', title: 'AS/RS & Warehouse Automation Systems' },
  { url: '/factory-automation/', file: 'factory-automation/index.html', title: 'Factory & Production Automation' },
  { url: '/laser-processing/', file: 'laser-processing/index.html', title: 'Laser Processing & Metal Fabrication' },
  { url: '/coating-printing-converting/', file: 'coating-printing-converting/index.html', title: 'Coating, Printing & Converting Equipment' },
  { url: '/packaging-bag-making/', file: 'packaging-bag-making/index.html', title: 'Packaging & Bag Making Equipment' },
  { url: '/privacy/', file: 'privacy/index.html', title: 'Privacy Policy' },
  { url: '/terms/', file: 'terms/index.html', title: 'Terms of Use' },
];

function stripHtml(value) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function listValues(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(item => String(item || '').trim()).filter(Boolean);
  return String(value).split(/\r?\n|,/).map(item => item.trim()).filter(Boolean);
}

function normalizeSlug(value, fallback) {
  const raw = String(value || fallback || '').trim().replace(/\.html$/i, '');
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function readPosts() {
  if (!fs.existsSync(POST_DIR)) return [];
  return fs.readdirSync(POST_DIR)
    .filter(name => name.endsWith('.json'))
    .map(name => {
      const file = path.join(POST_DIR, name);
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      } catch (error) {
        console.warn(`Skipping ${name}: ${error.message}`);
        return null;
      }
    })
    .filter(Boolean);
}

function buildDoc(post) {
  const contentType = post.contentType === 'case' ? 'case' : 'blog';
  const slug = normalizeSlug(post.urlSlug, post.fileName);
  if (!slug) return null;

  const outputPath = path.join(ROOT, contentType, slug, 'index.html');
  if (!fs.existsSync(outputPath)) return null;

const SCENARIOS_PATH = path.join(ROOT, 'content', 'static-posts', 'blog-scenarios.json');
let scenarioMap = null;

function scenarioLabel(post) {
  if (post.contentType !== 'blog') return '';
  if (!scenarioMap) {
    try {
      scenarioMap = JSON.parse(fs.readFileSync(SCENARIOS_PATH, 'utf8')).posts || {};
    } catch (error) {
      scenarioMap = {};
    }
  }
  const entry = scenarioMap[post.urlSlug];
  return entry ? entry.label : '';
}

  const bodySource = [post.summary, post.challenge, post.solutionDetail, post.layoutWorkflow, post.contentHtml]
    .filter(Boolean)
    .join(' ');
  const listSource = [
    ...listValues(post.technology),
    ...listValues(post.results),
    ...listValues(post.equipmentList),
  ].join(' ');

  const body = stripHtml(`${bodySource} ${listSource}`).slice(0, BODY_CHAR_LIMIT);

  return {
    t: String(post.title || '').trim(),
    u: `/${contentType}/${slug}/`,
    k: contentType,
    c: String(scenarioLabel(post) || post.blogCategoryLabel || post.category || post.solutionLabel || '').trim(),
    i: String(post.industryLabel || post.industry || '').trim(),
    d: String(post.date || '').trim(),
    s: stripHtml(post.summary || '').slice(0, 320),
    b: body,
    w: listValues(post.keywords).slice(0, 12),
  };
}

function buildPageDoc(page) {
  const file = path.join(ROOT, page.file);
  if (!fs.existsSync(file)) return null;
  const html = fs.readFileSync(file, 'utf8');
  const withoutChrome = html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  const description = (html.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || '';
  return {
    t: page.title,
    u: page.url,
    k: 'page',
    c: 'Site page',
    i: '',
    d: '',
    s: stripHtml(description).slice(0, 320),
    b: stripHtml(withoutChrome).slice(0, PAGE_BODY_LIMIT),
    w: [],
  };
}

function main() {
  const posts = readPosts();
  const docs = [];

  for (const page of MAIN_PAGES) {
    const doc = buildPageDoc(page);
    if (doc) docs.push(doc);
  }

  for (const post of posts) {
    const doc = buildDoc(post);
    if (doc) docs.push(doc);
  }

  const payload = {
    v: 1,
    generated: new Date().toISOString().slice(0, 10),
    count: docs.length,
    docs,
  };

  fs.writeFileSync(OUTPUT, `${JSON.stringify(payload)}\n`, 'utf8');
  const sizeKb = (fs.statSync(OUTPUT).size / 1024).toFixed(0);
  console.log(`Search index written: ${path.relative(ROOT, OUTPUT)} (${docs.length} documents, ${sizeKb} KB)`);
}

main();

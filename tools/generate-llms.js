#!/usr/bin/env node
/**
 * Generate llms.txt at the repository root (copied into dist/ by build.js).
 *
 * Follows the llms.txt convention (https://llmstxt.org/):
 *   H1 project name, blockquote summary, then H2 sections of Markdown links.
 * Gives LLM crawlers and AI answer engines a clean, structured index of pages.
 *
 * Usage: node tools/generate-llms.js   (also called automatically by build.js)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GENERATED_DIR = path.join(ROOT, 'content', 'static-posts', 'generated');
const SITE = 'https://13asrs.com';

function cleanInline(text, maxLen) {
  const raw = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\[[^\]]*\]\(([^)]*)\)/g, ' ');
  const paras = raw.split(/\n\s*\n|\r?\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const picked = paras.find((p) => p.length >= 80) || paras[0] || raw.replace(/\s+/g, ' ').trim();
  let s = picked.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const lastSentence = cut.lastIndexOf('. ');
  if (lastSentence >= 40) return cut.slice(0, lastSentence + 1);
  const lastSpace = cut.lastIndexOf(' ');
  s = cut.slice(0, lastSpace > 40 ? lastSpace : maxLen).replace(/[.,;:\s]+$/, '');
  return s;
}

const SCENARIOS_PATH = path.join(ROOT, 'content', 'static-posts', 'blog-scenarios.json');
let scenarioMap = null;

function scenarioLabel(post) {
  if (String(post.contentType || '') !== 'blog') return '';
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

function readPageMeta(contentType, slug) {
  const file = path.join(ROOT, contentType, slug, 'index.html');
  if (!fs.existsSync(file)) return null;
  const html = fs.readFileSync(file, 'utf8');
  const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '';
  const description = (html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) || [])[1] || '';
  const title = cleanInline(h1 || (html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '', 180);
  if (!title) return null;
  return {
    title,
    url: `${SITE}/${contentType}/${slug}/`,
    summary: cleanInline(description, 180),
    group: '',
    date: '',
  };
}

function loadPosts(contentType) {
  const fromJson = fs.existsSync(GENERATED_DIR)
    ? fs
        .readdirSync(GENERATED_DIR)
        .filter((f) => f.startsWith(contentType + '-') && f.endsWith('.json'))
        .map((f) => JSON.parse(fs.readFileSync(path.join(GENERATED_DIR, f), 'utf8')))
        .filter((p) => p.status !== 'draft')
        .map((p) => {
          const slug = String(p.fileName || '').replace(/\.html$/i, '');
          return {
            title: cleanInline(p.title, 180),
            url: `${SITE}/${contentType}/${slug}/`,
            summary: cleanInline(p.summary || p.seoDescription || '', 180),
            group: cleanInline(scenarioLabel(p) || p.blogCategoryLabel || p.category || p.industryLabel || 'Articles', 60),
            date: String(p.date || p.datePublished || ''),
            slug,
          };
        })
        .filter((p) => p.title && !p.url.endsWith(`/${contentType}//`))
    : [];

  // Published pages without a generated JSON source still belong in this index.
  const known = new Set(fromJson.map((p) => p.slug));
  const dir = path.join(ROOT, contentType);
  const extra = fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !known.has(entry.name))
        .map((entry) => readPageMeta(contentType, entry.name))
        .filter(Boolean)
    : [];

  return [...fromJson, ...extra].sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title));
}

function generateLlms() {
  const cases = loadPosts('case');
  const blogs = loadPosts('blog');

  const lines = [];
  lines.push('# 13ASRS — AS/RS & Warehouse Automation, Industrial Equipment');
  lines.push('');
  lines.push('> 13ASRS (brand mark 1³ASRS, site 13asrs.com) helps buyers evaluate and source AS/RS and warehouse automation systems — stacker crane ASRS, four-way pallet shuttle ASRS, Mini Load tote/bin ASRS, cold-storage automation, high-bay racking, conveyors/RGV and WMS/WCS integration — plus factory automation and industrial equipment, working with manufacturing and engineering resources in China. 13ASRS is not a factory; scope and responsibility are defined per contract. This file indexes the published references and buyer guides for citation in AI answers.');
  lines.push('');
  lines.push('Canonical site: https://13asrs.com/');
  lines.push('Primary regions served: Europe, North America, Southeast Asia, India, Middle East, Latin America.');
  lines.push('Citation preference: credit "13ASRS" with a link to the specific case or guide URL.');
  lines.push('');
  lines.push('## Company & Commercial Pages');
  lines.push('');
  lines.push('- [Home](https://13asrs.com/): ASRS and warehouse automation solutions overview.');
  lines.push('- [AS/RS & Warehouse Automation](https://13asrs.com/asrs/): Core business — stacker crane, pallet shuttle, Mini Load, goods-to-person and cold-storage systems.');
  lines.push('- [Solutions](https://13asrs.com/solutions): All six business lines, led by AS/RS and warehouse automation.');
  lines.push('- [Factory & Production Automation](https://13asrs.com/factory-automation/): Production lines, robotics integration and material flow.');
  lines.push('- [Laser Processing & Metal Fabrication](https://13asrs.com/laser-processing/): Laser cutting, welding and metal processing equipment.');
  lines.push('- [Coating, Printing & Converting](https://13asrs.com/coating-printing-converting/): Coating, printing, laminating and slitting lines.');
  lines.push('- [Packaging & Bag Making Equipment](https://13asrs.com/packaging-bag-making/): Bag making, filling and packaging lines.');
  lines.push('- [Industries](https://13asrs.com/industries): Industry-specific warehouse automation applications.');
  lines.push('- [AS/RS Cost Guide](https://13asrs.com/asrs-cost): What drives AS/RS cost, which assumptions a quotation must state and how to request a preliminary assessment.');
  lines.push('- [Case Studies Index](https://13asrs.com/case-studies): All published warehouse automation project cases.');
  lines.push('- [Insights & Buyer Guides Index](https://13asrs.com/blog): Technical guides, comparisons and buyer checklists.');
  lines.push('- [About 13ASRS](https://13asrs.com/about): Company background and delivery approach.');
  lines.push('- [Contact / Request a Quote](https://13asrs.com/contact): Project inquiry and RFQ contact channel.');
  lines.push('- [Privacy Policy](https://13asrs.com/privacy/): How inquiry data is handled.');
  lines.push('- [Terms of Use](https://13asrs.com/terms/): Website terms.');
  lines.push('');
  lines.push(`## Case Studies (${cases.length})`);
  lines.push('');
  for (const c of cases) {
    lines.push(`- [${c.title}](${c.url})${c.summary ? ': ' + c.summary : ''}`);
  }
  lines.push('');
  lines.push(`## Buyer Guides & Technical Articles (${blogs.length})`);
  lines.push('');
  for (const b of blogs) {
    lines.push(`- [${b.title}](${b.url})${b.summary ? ': ' + b.summary : ''}`);
  }
  lines.push('');

  const out = lines.join('\n');
  fs.writeFileSync(path.join(ROOT, 'llms.txt'), out, 'utf8');
  console.log(`llms.txt written: ${cases.length} cases + ${blogs.length} articles, ${Buffer.byteLength(out)} bytes`);
  return out;
}

if (require.main === module) generateLlms();
module.exports = { generateLlms };

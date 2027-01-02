#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRAFT_DIR = path.join(ROOT, 'content', 'static-posts', 'generated');
const MANIFEST_PATH = path.join(ROOT, 'content', 'static-posts', 'image-manifest.json');
const HOME_LATEST_LIMIT = 6;
const BLOG_PAGE_SIZE = 24;
const SITE_ORIGIN = 'https://13asrs.com';

const CARD_SIZES = '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 390px';
const ROW_SIZES = '(max-width: 640px) 132px, (max-width: 1023px) 320px, 391px';
const CARD_KEYWORDS_PATH = path.join(ROOT, 'content', 'static-posts', 'card-keywords.json');
const SCENARIOS_PATH = path.join(ROOT, 'content', 'static-posts', 'blog-scenarios.json');
const SCENARIO_GROUP_LABELS = {
  warehouse: 'Warehouse & logistics',
  production: 'Production lines',
};
const CATEGORY_PAGE_SIZE = 24;
const FEATURED_SIZES = '(max-width: 900px) 92vw, 620px';
const SLIDER_SIZES = '(max-width: 640px) 92vw, 520px';

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function stripHtml(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeSlug(value, fallback) {
  const raw = String(value || fallback || '').trim().replace(/\.html$/i, '');
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function listValues(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(item => String(item || '').trim()).filter(Boolean);
  return String(value).split(/\r?\n|,/).map(item => item.trim()).filter(Boolean);
}

function excerpt(item, length = 155) {
  const source = item.summary || item.plainText || stripHtml(item.contentHtml || item.content || '');
  return source.length > length ? `${source.slice(0, length)}...` : source;
}

function getCover(item) {
  if (item.coverImage) return item.coverImage;
  const imgMatch = String(item.contentHtml || item.content || '').match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
  return imgMatch ? imgMatch[1] : '';
}

function readImageManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    console.warn(`Could not read image manifest: ${error.message}`);
    return {};
  }
}

const IMAGE_MANIFEST = readImageManifest();

function readCardKeywords() {
  if (!fs.existsSync(CARD_KEYWORDS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(CARD_KEYWORDS_PATH, 'utf8'));
  } catch (error) {
    console.warn(`Could not read card keywords: ${error.message}`);
    return {};
  }
}

const CARD_KEYWORDS = readCardKeywords();

function getCardKeywords(item) {
  const entry = CARD_KEYWORDS[item.urlSlug] || CARD_KEYWORDS[item.id] || {};
  return {
    keywords: Array.isArray(entry.keywords) ? entry.keywords.filter(Boolean) : [],
    longTail: Array.isArray(entry.longTail) ? entry.longTail.filter(Boolean) : [],
  };
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let scenarioCache = null;

function getScenarios() {
  if (scenarioCache) return scenarioCache;
  try {
    scenarioCache = JSON.parse(fs.readFileSync(SCENARIOS_PATH, 'utf8'));
  } catch (error) {
    scenarioCache = { categories: [], posts: {} };
  }
  return scenarioCache;
}

function scenarioOf(item) {
  const data = getScenarios();
  const posts = data.posts || {};
  return posts[item.urlSlug] || posts[normalizeSlug(item.urlSlug, item.fileName)] || null;
}

function categorySlugOf(item) {
  const scenario = scenarioOf(item);
  if (scenario && scenario.slug) return scenario.slug;
  return item.blogCategory || slugify(item.blogCategoryLabel || item.category || '');
}

function categoryLabelOf(item) {
  const scenario = scenarioOf(item);
  if (scenario && scenario.label) return scenario.label;
  return item.blogCategoryLabel || item.category || '';
}

function categoryDefinition(slug) {
  const data = getScenarios();
  return (data.categories || []).find(entry => entry.slug === slug) || null;
}

function categoryHrefOf(item) {
  const slug = categorySlugOf(item);
  return slug ? `/blog/category/${slug}/` : '';
}

function yearMonth(value) {
  const match = /^(\d{4})-(\d{2})/.exec(String(value || ''));
  return match ? `${match[1]}-${match[2]}` : '';
}

function renderKeywordChips(keywords, limit = 3) {
  const list = keywords.slice(0, limit);
  if (!list.length) return '';
  return `<ul class="card-keywords" data-i18n-skip="true" aria-label="Keywords">${list.map(value => `<li>${escapeHtml(value)}</li>`).join('')}</ul>`;
}

function renderLongTail(longTail, limit = 2) {
  const list = longTail.slice(0, limit);
  if (!list.length) return '';
  return `<p class="card-longtail" data-i18n-skip="true">${list.map(escapeHtml).join(' &middot; ')}</p>`;
}

function getOutputPath(item) {
  const contentType = item.contentType === 'case' ? 'case' : 'blog';
  const slug = normalizeSlug(item.urlSlug, item.fileName);
  if (!slug) return '';
  return `${contentType}/${slug}/index.html`;
}

function getHref(item) {
  return `/${item.outputPath.replace(/index\.html$/i, '')}`;
}

function enrichPost(item, draftPath) {
  const outputPath = getOutputPath(item);
  if (!outputPath) return null;
  if (!fs.existsSync(path.join(ROOT, outputPath))) return null;
  const slug = outputPath.split('/')[1];
  return {
    ...item,
    id: item.id || slug,
    urlSlug: item.urlSlug || slug,
    outputPath,
    draftPath: path.relative(ROOT, draftPath).replace(/\\/g, '/'),
  };
}

function readGeneratedPosts() {
  if (!fs.existsSync(DRAFT_DIR)) return [];
  return fs.readdirSync(DRAFT_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
    .map(entry => {
      const draftPath = path.join(DRAFT_DIR, entry.name);
      try {
        return enrichPost(JSON.parse(fs.readFileSync(draftPath, 'utf8').replace(/^\uFEFF/, '')), draftPath);
      } catch (error) {
        console.warn(`Skipping ${entry.name}: ${error.message}`);
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.publishedAt || b.date || b.updatedAt || 0) - new Date(a.publishedAt || a.date || a.updatedAt || 0));
}

function replaceDivById(html, id, nextMarkup) {
  const openTag = new RegExp(`<div\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>`, 'i').exec(html);
  if (!openTag) throw new Error(`Could not find ${id} opening tag.`);

  const tagPattern = /<\/?div\b[^>]*>/gi;
  tagPattern.lastIndex = openTag.index + openTag[0].length;
  let depth = 1;
  let match;

  while ((match = tagPattern.exec(html))) {
    if (match[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        return `${html.slice(0, openTag.index)}${nextMarkup}${html.slice(tagPattern.lastIndex)}`;
      }
    } else {
      depth += 1;
    }
  }

  throw new Error(`Could not find ${id} closing tag.`);
}

/**
 * Emits a responsive, lazy-loaded cover image.
 * Falls back to the original file when no WebP variant exists (remote covers, legacy assets).
 */
function renderMedia(className, item, options = {}) {
  const cover = getCover(item);
  if (!cover) return '';
  const { eager = false, sizes = CARD_SIZES } = options;
  const title = escapeHtml(item.title || '13ASRS article');
  const href = escapeHtml(getHref(item));
  const entry = IMAGE_MANIFEST[cover];
  const variants = entry && entry.variants ? entry.variants : null;
  const loading = eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';

  if (variants && variants[480] && variants[800]) {
    const srcset = `/${variants[480]} 480w, /${variants[800]} 800w`;
    const dimensions = entry.w && entry.h ? ` width="${entry.w}" height="${entry.h}"` : '';
    return `<a class="${className}" href="${href}"><img src="/${variants[800]}" srcset="${srcset}" sizes="${sizes}"${dimensions} ${loading} decoding="async" alt="${title}"></a>`;
  }

  return `<a class="${className}" href="${href}"><img src="${escapeHtml(cover)}" ${loading} decoding="async" alt="${title}"></a>`;
}

function renderBlogCard(item) {
  const href = escapeHtml(getHref(item));
  const title = escapeHtml(item.title || 'Automation Article');
  const { keywords, longTail } = getCardKeywords(item);
  const categoryLabel = categoryLabelOf(item) || 'Blog';
  const categoryHref = categoryHrefOf(item);
  const month = yearMonth(item.date);
  const categoryMarkup = categoryHref
    ? `<a class="blog-row-category" href="${categoryHref}">${escapeHtml(categoryLabel)}</a>`
    : `<span class="blog-row-category">${escapeHtml(categoryLabel)}</span>`;

  return `
                    <article class="blog-index-card blog-row-card" data-static-post-id="${escapeHtml(item.id)}" data-category="${escapeHtml(categorySlugOf(item))}">
                        ${renderMedia('blog-row-media', item, { sizes: ROW_SIZES })}
                        <div class="blog-row-body">
                            <div class="blog-row-meta">${month ? `<time class="blog-row-date" datetime="${escapeHtml(item.date)}">${month}</time>` : ''}${categoryMarkup}</div>
                            ${renderKeywordChips(keywords)}
                            ${renderLongTail(longTail)}
                            <h3><a href="${href}" data-i18n-skip="true">${title}</a></h3>
                            <p class="blog-row-excerpt"><span data-i18n-skip="true">${escapeHtml(excerpt(item, 260))}</span></p>
                        </div>
                    </article>`;
}

function renderFeaturedBlog(item) {
  if (!item) return '';
  const href = escapeHtml(getHref(item));
  const title = escapeHtml(item.title || 'Automation Article');
  return `<article class="blog-featured-card" data-static-post-id="${escapeHtml(item.id)}">
                    ${renderMedia('blog-featured-media', item, { eager: true, sizes: FEATURED_SIZES })}
                    <div class="blog-featured-body">
                        <h3><a href="${href}">${title}</a></h3>
                        <p>${escapeHtml(excerpt(item, 150))}</p>
                        <a href="${href}" class="text-link">Read article</a>
                    </div>
                </article>`;
}

function renderEmptyBlogPanel() {
  return `<div class="blog-empty-panel">
                    <div>
                        <span class="eyebrow">Static Library</span>
                        <h3>No local blog pages yet</h3>
                        <p>Generate a blog page in the local Static Blog / Case Studio and it will appear here.</p>
                    </div>
                </div>`;
}

function renderCaseCard(item) {
  const href = escapeHtml(getHref(item));
  const rawTitle = item.title || 'Automation Case Study';
  const title = escapeHtml(rawTitle);
  const { keywords, longTail } = getCardKeywords(item);
  const solutionLabel = item.solutionLabel || item.functionLabel || item.category || 'Automation project';
  const industryLabel = item.industryLabel || item.industry || 'Industry';
  const country = item.countryLabel || item.country || '';
  const description = excerpt(item, Math.max(rawTitle.length - 3, 30));

  return `
                    <article class="blog-index-card case-card-filter" data-case-id="${escapeHtml(item.id)}" data-function="${escapeHtml(item.functionCategory || item.function || '')}" data-industry="${escapeHtml(item.industry || '')}" data-solution="${escapeHtml(item.solution || '')}" data-application="${escapeHtml(item.application || '')}" data-country="${escapeHtml(country)}">
                        ${renderMedia('blog-index-media', item)}
                        <div class="blog-index-body case-card-body">
                            <h3><a href="${href}" data-i18n-skip="true">${title}</a></h3>
                            <div class="blog-card-meta"><span>${escapeHtml(solutionLabel)}</span><span>${escapeHtml(industryLabel)}</span>${country ? `<span class="case-card-country">${escapeHtml(country)}</span>` : ''}</div>
                            ${renderKeywordChips(keywords, 2)}
                            ${renderLongTail(longTail)}
                            <p class="case-card-excerpt"><span data-i18n-skip="true">${escapeHtml(description)}</span></p>
                        </div>
                    </article>`;
}

function renderLatestCaseSlider(items) {
  const cards = items.map((item, index) => {
    const href = escapeHtml(getHref(item));
    const title = escapeHtml(item.title || 'Automation Case Study');
    return `
            <article class="latest-case-card" data-case-id="${escapeHtml(item.id)}">
                ${renderMedia('latest-case-media', item, { eager: index === 0, sizes: SLIDER_SIZES })}
                <div class="latest-case-body">
                    <span class="eyebrow">${escapeHtml(item.industryLabel || item.industry || item.category || 'Case Study')}</span>
                    <h3><a href="${href}">${title}</a></h3>
                    <p>${escapeHtml(excerpt(item, 125))}</p>
                    <div class="latest-case-meta"><span>${escapeHtml(item.functionLabel || item.functionCategory || item.solutionLabel || 'Automation Solution')}</span><span>${String(index + 1).padStart(2, '0')}</span></div>
                    <a class="text-link" href="${href}">View complete case</a>
                </div>
            </article>`;
  }).join('');

  if (!items.length) {
    return `<div class="blog-single-note"><h3>No local case pages yet</h3><p>Generate a case page in the local Studio and it will appear here.</p></div>`;
  }

  return `
        <div class="latest-case-slider" data-latest-case-slider>
            <div class="latest-case-controls">
                <a class="text-link" href="/case-studies">Browse all case studies</a>
            </div>
            <div class="latest-case-frame">
                <button class="slider-btn slider-btn-prev" type="button" data-slider-prev aria-label="Previous case">&lsaquo;</button>
                <div class="latest-case-track" tabindex="0">${cards}
                </div>
                <button class="slider-btn slider-btn-next" type="button" data-slider-next aria-label="Next case">&rsaquo;</button>
            </div>
        </div>`;
}

function blogPageHref(pageNumber) {
  return pageNumber <= 1 ? '/blog' : `/blog/page/${pageNumber}/`;
}

function renderPagination({ pageNumber, totalPages, totalItems, pageStart, pageEnd, basePath, hrefBuilder }) {
  if (totalPages <= 1) return '';

  const pageHref = page => (typeof hrefBuilder === 'function'
    ? hrefBuilder(page)
    : (basePath === 'blog' ? blogPageHref(page) : `/${basePath}?page=${page}`));
  const numbers = [];
  for (let page = 1; page <= totalPages; page += 1) {
    const isCurrent = page === pageNumber;
    numbers.push(`<li>${isCurrent
      ? `<span class="pagination-number is-current" aria-current="page">${page}</span>`
      : `<a class="pagination-number" href="${pageHref(page)}">${page}</a>`}</li>`);
  }

  const prev = pageNumber > 1
    ? `<a class="pagination-step" href="${pageHref(pageNumber - 1)}" rel="prev">Previous</a>`
    : '<span class="pagination-step is-disabled" aria-hidden="true">Previous</span>';
  const next = pageNumber < totalPages
    ? `<a class="pagination-step" href="${pageHref(pageNumber + 1)}" rel="next">Next</a>`
    : '<span class="pagination-step is-disabled" aria-hidden="true">Next</span>';

  return `<nav class="pagination-bar" aria-label="Pagination">
                    <p class="pagination-summary">Showing ${pageStart}&ndash;${pageEnd} of ${totalItems} articles</p>
                    <div class="pagination-controls">${prev}
                        <ol class="pagination-list">${numbers.join('')}</ol>
                        ${next}</div>
                </nav>`;
}

function toRootRelativeAssets(html) {
  return html.replace(/\b(src|href)="([^"]+)"/g, (match, attribute, value) => {
    if (/^(?:https?:|mailto:|tel:|#|\/\/|data:)/i.test(value)) return match;
    if (value.startsWith('/')) return match;
    return `${attribute}="/${value}"`;
  });
}

function applyBlogPageHead(html, { pageNumber, totalPages }) {
  if (pageNumber <= 1) return html;

  const canonical = `${SITE_ORIGIN}${blogPageHref(pageNumber)}`;
  const title = `Blog Page ${pageNumber} of ${totalPages} | ASRS & Smart Factory Insights | 13ASRS`;
  const prevLink = pageNumber > 1 ? `\n    <link rel="prev" href="${SITE_ORIGIN}${blogPageHref(pageNumber - 1)}">` : '';
  const nextLink = pageNumber < totalPages ? `\n    <link rel="next" href="${SITE_ORIGIN}${blogPageHref(pageNumber + 1)}">` : '';

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${canonical}">${prevLink}${nextLink}`);
}

function collectBlogCategories(posts) {
  const counts = new Map();
  for (const item of posts) {
    const slug = categorySlugOf(item);
    if (!slug) continue;
    counts.set(slug, (counts.get(slug) || 0) + 1);
  }

  const definitions = getScenarios().categories || [];
  if (definitions.length) {
    const ordered = definitions
      .map(entry => ({
        slug: entry.slug,
        label: entry.label,
        group: entry.group || 'other',
        blurb: entry.blurb || '',
        count: counts.get(entry.slug) || 0,
      }))
      .filter(entry => entry.count > 0);

    const known = new Set(ordered.map(entry => entry.slug));
    for (const [slug, count] of counts) {
      if (known.has(slug)) continue;
      const sample = posts.find(item => categorySlugOf(item) === slug);
      ordered.push({ slug, label: categoryLabelOf(sample) || slug, group: 'other', blurb: '', count });
    }
    return ordered;
  }

  const map = new Map();
  for (const item of posts) {
    const slug = categorySlugOf(item);
    if (!slug) continue;
    const label = categoryLabelOf(item) || slug;
    const entry = map.get(slug) || { slug, label, group: 'other', blurb: '', count: 0 };
    entry.count += 1;
    map.set(slug, entry);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function renderCategoryChip(entry, activeSlug) {
  const active = entry.slug === activeSlug ? ' is-active' : '';
  return `<a class="category-chip${active}" href="/blog/category/${entry.slug}/">${escapeHtml(entry.label)} <span class="category-chip-count">${entry.count}</span></a>`;
}

function renderCategoryStrip(categories, activeSlug, totalCount) {
  const allChip = `<a class="category-chip${activeSlug ? '' : ' is-active'}" href="/blog">All articles <span class="category-chip-count">${totalCount}</span></a>`;
  const groups = new Map();

  for (const entry of categories) {
    const key = entry.group || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  const groupOrder = ['warehouse', 'production'];
  const orderedKeys = [...groupOrder.filter(key => groups.has(key)), ...[...groups.keys()].filter(key => !groupOrder.includes(key))];

  const groupMarkup = orderedKeys.map((key, index) => {
    const label = SCENARIO_GROUP_LABELS[key] || 'Other';
    const chips = groups.get(key).map(entry => renderCategoryChip(entry, activeSlug));
    if (index === 0) chips.unshift(allChip);
    return `<div class="category-group"><span class="category-group-label">${escapeHtml(label)}</span><div class="category-group-chips">${chips.join('')}</div></div>`;
  });

  if (!groupMarkup.length) {
    return `<div class="category-strip blog-decision-categories" id="blogCategoryStrip"><div class="category-group"><span class="category-group-label">Articles</span><div class="category-group-chips">${allChip}</div></div></div>`;
  }

  return `<div class="category-strip blog-decision-categories" id="blogCategoryStrip">${groupMarkup.join('')}</div>`;
}

function applyCategoryPageHead(html, { label, slug, count, pageNumber, totalPages, blurb }) {
  const suffix = pageNumber > 1 ? `page/${pageNumber}/` : '';
  const canonical = `${SITE_ORIGIN}/blog/category/${slug}/${suffix}`;
  const title = pageNumber > 1
    ? `${label} Articles - Page ${pageNumber} of ${totalPages} | 13ASRS`
    : `${label} Articles | 13ASRS Blog`;
  const description = blurb
    ? `${count} ${label} articles from 13ASRS. ${blurb}`
    : `Read ${count} ${label} articles from 13ASRS on warehouse automation, smart factory and industrial machinery projects.`;

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtml(description)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeHtml(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeHtml(description)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${canonical}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeHtml(title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeHtml(description)}">`)
    .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${canonical}">`);
}

function bakeBlogCategoryPages(posts) {
  const blogPath = path.join(ROOT, 'blog.html');
  const template = fs.readFileSync(blogPath, 'utf8');
  const categories = collectBlogCategories(posts);
  const categoryRoot = path.join(ROOT, 'blog', 'category');
  let written = 0;

  for (const category of categories) {
    const items = posts.filter(item => categorySlugOf(item) === category.slug);
    const totalPages = Math.max(1, Math.ceil(items.length / CATEGORY_PAGE_SIZE));

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const start = (pageNumber - 1) * CATEGORY_PAGE_SIZE;
      const slice = items.slice(start, start + CATEGORY_PAGE_SIZE);
      let html = template;

      if (/<div\b[^>]*\bid=["']blogCategoryStrip["']/i.test(html)) {
        html = replaceDivById(html, 'blogCategoryStrip', renderCategoryStrip(categories, category.slug, posts.length));
      }

      html = replaceDivById(html, 'blogFeaturedContainer', '');

      html = replaceDivById(
        html,
        'blogListContainer',
        `<div class="blog-index-grid blog-row-list" id="blogListContainer" data-static-post-ids="${escapeHtml(slice.map(item => item.id).join(','))}" data-page="${pageNumber}" data-total-pages="${totalPages}" data-category="${escapeHtml(category.slug)}">${slice.map(renderBlogCard).join('')}
                </div>`
      );

      const paginationMarkup = renderPagination({
        pageNumber,
        totalPages,
        totalItems: items.length,
        pageStart: start + 1,
        pageEnd: start + slice.length,
        hrefBuilder: page => (page <= 1 ? `/blog/category/${category.slug}/` : `/blog/category/${category.slug}/page/${page}/`),
      });

      if (/<div\b[^>]*\bid=["']blogPagination["']/i.test(html)) {
        html = replaceDivById(html, 'blogPagination', `<div id="blogPagination">${paginationMarkup}</div>`);
      }

      html = applyCategoryPageHead(html, {
        label: category.label,
        slug: category.slug,
        count: items.length,
        pageNumber,
        totalPages,
        blurb: category.blurb,
      });
      html = html.replace('<h2>Latest Blog Posts</h2>', `<h2>${escapeHtml(category.label)} Articles</h2>`);
      if (category.blurb) {
        html = html.replace(
          /<p>Every article here comes from a real 13ASRS project video[\s\S]*?<\/p>/i,
          `<p>${escapeHtml(category.blurb)}</p>`
        );
      }

      const dir = pageNumber === 1
        ? path.join(categoryRoot, category.slug)
        : path.join(categoryRoot, category.slug, 'page', String(pageNumber));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), toRootRelativeAssets(html), 'utf8');
      written += 1;
    }
  }

  if (fs.existsSync(categoryRoot)) {
    const valid = new Set(categories.map(entry => entry.slug));
    for (const entry of fs.readdirSync(categoryRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !valid.has(entry.name)) {
        fs.rmSync(path.join(categoryRoot, entry.name), { recursive: true, force: true });
      }
    }
  }

  return { categories: categories.length, pages: written };
}

function bakeBlogPage(posts) {
  const blogPath = path.join(ROOT, 'blog.html');
  const template = fs.readFileSync(blogPath, 'utf8');
  const [featured, ...rest] = posts;
  const totalItems = posts.length;

  const firstPageGridCount = Math.max(BLOG_PAGE_SIZE - 1, 1);
  const remainingAfterFirst = Math.max(rest.length - firstPageGridCount, 0);
  const totalPages = 1 + Math.ceil(remainingAfterFirst / BLOG_PAGE_SIZE);

  const pages = [];
  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    const sliceStart = pageNumber === 1 ? 0 : firstPageGridCount + (pageNumber - 2) * BLOG_PAGE_SIZE;
    const sliceEnd = pageNumber === 1 ? firstPageGridCount : sliceStart + BLOG_PAGE_SIZE;
    const gridItems = rest.slice(sliceStart, sliceEnd);
    const offset = pageNumber === 1 ? 0 : 1;
    pages.push({
      pageNumber,
      gridItems,
      // Page 1 also shows the featured article, which is article #1 overall.
      pageStart: pageNumber === 1 ? 1 : offset + sliceStart + 1,
      pageEnd: pageNumber === 1 ? 1 + gridItems.length : offset + sliceStart + gridItems.length,
    });
  }

  const categories = collectBlogCategories(posts);

  for (const page of pages) {
    const isFirstPage = page.pageNumber === 1;
    let html = template;

    if (/<div\b[^>]*\bid=["']blogCategoryStrip["']/i.test(html)) {
      html = replaceDivById(html, 'blogCategoryStrip', renderCategoryStrip(categories, '', posts.length));
    }

    html = replaceDivById(
      html,
      'blogFeaturedContainer',
      isFirstPage && featured
        ? `<div id="blogFeaturedContainer" class="blog-featured-slot">${renderFeaturedBlog(featured)}</div>`
        : ''
    );

    const gridMarkup = page.gridItems.length
      ? page.gridItems.map(renderBlogCard).join('')
      : (featured ? `<div class="blog-single-note"><h3>More articles are coming</h3><p>This local article is live. New generated blog pages will appear here.</p></div>` : renderEmptyBlogPanel());

    html = replaceDivById(
      html,
      'blogListContainer',
      `<div class="blog-index-grid blog-row-list" id="blogListContainer" data-static-post-ids="${escapeHtml(page.gridItems.map(item => item.id).join(','))}" data-page="${page.pageNumber}" data-total-pages="${totalPages}">${gridMarkup}
                </div>`
    );

    const paginationMarkup = renderPagination({
      pageNumber: page.pageNumber,
      totalPages,
      totalItems,
      pageStart: page.pageStart,
      pageEnd: page.pageEnd,
      basePath: 'blog',
    });

    if (/<div\b[^>]*\bid=["']blogPagination["']/i.test(html)) {
      html = replaceDivById(html, 'blogPagination', `<div id="blogPagination">${paginationMarkup}</div>`);
    } else if (paginationMarkup) {
      html = html.replace(/(<div class="blog-index-grid" id="blogListContainer")/i, `${paginationMarkup}\n                $1`);
    }

    if (isFirstPage) {
      fs.writeFileSync(blogPath, html, 'utf8');
      continue;
    }

    const pageDir = path.join(ROOT, 'blog', 'page', String(page.pageNumber));
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(
      path.join(pageDir, 'index.html'),
      toRootRelativeAssets(applyBlogPageHead(html, { pageNumber: page.pageNumber, totalPages })),
      'utf8'
    );
  }

  // Remove stale pagination directories left by earlier runs with more pages.
  const pageRoot = path.join(ROOT, 'blog', 'page');
  if (fs.existsSync(pageRoot)) {
    for (const entry of fs.readdirSync(pageRoot, { withFileTypes: true })) {
      const number = Number(entry.name);
      if (entry.isDirectory() && Number.isFinite(number) && number > totalPages) {
        fs.rmSync(path.join(pageRoot, entry.name), { recursive: true, force: true });
      }
    }
  }

  return { totalPages, totalItems };
}

function bakeCasePage(posts) {
  const casePath = path.join(ROOT, 'case-studies.html');
  let html = fs.readFileSync(casePath, 'utf8');
  const gridMarkup = posts.length
    ? posts.map(renderCaseCard).join('')
    : `<div class="blog-single-note"><h3>No local case pages yet</h3><p>Generate a case page in the local Studio and it will appear here.</p></div>`;
  html = replaceDivById(html, 'caseGrid', `<div class="blog-index-grid case-index-grid" id="caseGrid" data-static-case-ids="${escapeHtml(posts.map(item => item.id).join(','))}" data-total-cases="${posts.length}">${gridMarkup}
                </div>`);
  fs.writeFileSync(casePath, html, 'utf8');
}

function bakeHomeLatestCases(posts) {
  const homePath = path.join(ROOT, 'index.html');
  if (!fs.existsSync(homePath)) return;
  let html = fs.readFileSync(homePath, 'utf8');
  if (!/\bid=["']latestBlogGrid["']/.test(html)) {
    console.log('Homepage has no #latestBlogGrid (Latest Case Studies section removed) - skipped.');
    return;
  }
  const latest = posts.slice(0, HOME_LATEST_LIMIT);
  html = replaceDivById(html, 'latestBlogGrid', `<div class="card-grid" id="latestBlogGrid" data-static-case-ids="${escapeHtml(latest.map(item => item.id).join(','))}">${renderLatestCaseSlider(latest)}
                </div>`);
  fs.writeFileSync(homePath, html, 'utf8');
}

function main() {
  const posts = readGeneratedPosts();
  const blogs = posts.filter(item => item.contentType !== 'case');
  const cases = posts.filter(item => item.contentType === 'case');
  const skipHome = process.argv.includes('--skip-home');
  const blogStats = bakeBlogPage(blogs);
  const categoryStats = bakeBlogCategoryPages(blogs);
  bakeCasePage(cases);
  if (!skipHome) bakeHomeLatestCases(cases);
  console.log(`Baked ${blogs.length} local blog pages into ${blogStats.totalPages} paginated blog pages, ${categoryStats.categories} blog categories into ${categoryStats.pages} category pages, and ${cases.length} local case pages into the case index${skipHome ? ' (homepage left untouched)' : ''}.`);
}

main();

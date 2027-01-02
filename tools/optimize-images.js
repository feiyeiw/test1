#!/usr/bin/env node
/**
 * Image pipeline for 13asrs.com list pages and social previews.
 *
 * 1. Downloads external (expiring) cover images into images/uploads/ and rewrites the post JSON.
 * 2. Generates 480w / 800w WebP variants for every post cover used on list pages.
 * 3. Writes content/static-posts/image-manifest.json (natural width/height + variant paths)
 *    so the list bakers can emit width/height/srcset without re-reading the files.
 * 4. Generates 1200x630 Open Graph images into images/og/.
 * 5. Generates an optimized homepage hero WebP (the current PNG background is ~1.5 MB).
 *
 * Everything is written under images/ because build.js copies that directory verbatim
 * (no content hashing), which keeps the URLs stable for srcset and og:image.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const POST_DIR = path.join(ROOT, 'content', 'static-posts', 'generated');
const MANIFEST_PATH = path.join(ROOT, 'content', 'static-posts', 'image-manifest.json');
const VARIANT_WIDTHS = [480, 800];
const WEBP_QUALITY = 78;

const OG_TARGETS = [
  { page: 'index', source: 'hero-home-automation-factory.png' },
  { page: 'about', source: 'hero-about-automation.webp' },
  { page: 'solutions', source: 'hero-solutions-automation.webp' },
  { page: 'industries', source: 'hero-industries-automation.jpeg' },
  { page: 'case-studies', source: 'hero-case-studies-automation.webp' },
  { page: 'blog', source: 'hero-blog-knowledge-center.jpeg' },
  { page: 'contact', source: 'hero-contact-consultation.jpeg' },
  { page: 'asrs-cost', source: 'system-acr.webp' },
];

function isRemote(value) {
  return /^https?:\/\//i.test(String(value || '').trim());
}

function download(url, destination) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (13asrs image pipeline)' } }, response => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        resolve(download(response.headers.location, destination));
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }
      const file = fs.createWriteStream(destination);
      response.pipe(file);
      file.on('finish', () => file.close(() => resolve(destination)));
      file.on('error', reject);
    });
    request.on('error', reject);
    request.setTimeout(30000, () => request.destroy(new Error('timeout')));
  });
}

function readPosts() {
  if (!fs.existsSync(POST_DIR)) return [];
  return fs.readdirSync(POST_DIR)
    .filter(name => name.endsWith('.json'))
    .map(name => {
      const file = path.join(POST_DIR, name);
      try {
        return { file, data: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) };
      } catch (error) {
        console.warn(`Skipping ${name}: ${error.message}`);
        return null;
      }
    })
    .filter(Boolean);
}

function variantPath(source, width) {
  const parsed = path.parse(source);
  return path.join(parsed.dir, `${parsed.name}-${width}.webp`).replace(/\\/g, '/');
}

function needsRegeneration(sourceFile, targetFile) {
  if (!fs.existsSync(targetFile)) return true;
  return fs.statSync(targetFile).mtimeMs < fs.statSync(sourceFile).mtimeMs;
}

async function main() {
  const posts = readPosts();
  const manifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : {};

  // 1. Pull remote covers local so signed YouTube URLs cannot expire later.
  let downloaded = 0;
  for (const { file, data } of posts) {
    const cover = String(data.coverImage || '').trim();
    if (!isRemote(cover)) continue;
    const slug = String(data.urlSlug || path.basename(file, '.json')).trim();
    const local = `images/uploads/${slug}-cover.jpg`;
    const absolute = path.join(ROOT, local);
    try {
      if (!fs.existsSync(absolute)) {
        fs.mkdirSync(path.dirname(absolute), { recursive: true });
        await download(cover, absolute);
      }
      data.coverImage = local;
      fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      downloaded += 1;
      console.log(`Downloaded remote cover -> ${local}`);
    } catch (error) {
      console.warn(`Could not download cover for ${slug}: ${error.message}`);
    }
  }

  // 2 + 3. WebP variants and dimension manifest for every local cover.
  const covers = new Set();
  for (const { data } of posts) {
    const cover = String(data.coverImage || '').trim();
    if (cover && !isRemote(cover)) covers.add(cover);
  }

  let generated = 0;
  let skipped = 0;
  for (const cover of covers) {
    const sourceFile = path.join(ROOT, cover);
    if (!fs.existsSync(sourceFile)) {
      console.warn(`Missing cover file: ${cover}`);
      continue;
    }
    const entry = manifest[cover] || {};
    try {
      const metadata = await sharp(sourceFile).metadata();
      entry.w = metadata.width || 0;
      entry.h = metadata.height || 0;
      entry.variants = entry.variants || {};

      for (const width of VARIANT_WIDTHS) {
        const target = variantPath(cover, width);
        const targetFile = path.join(ROOT, target);
        entry.variants[width] = target;
        if (!needsRegeneration(sourceFile, targetFile)) {
          skipped += 1;
          continue;
        }
        await sharp(sourceFile)
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY, effort: 4 })
          .toFile(targetFile);
        generated += 1;
      }
      manifest[cover] = entry;
    } catch (error) {
      console.warn(`Could not process ${cover}: ${error.message}`);
    }
  }

  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  // 4. Open Graph images (1200x630, centre crop, JPG for maximum platform support).
  const ogDir = path.join(ROOT, 'images', 'og');
  fs.mkdirSync(ogDir, { recursive: true });
  let ogGenerated = 0;
  for (const target of OG_TARGETS) {
    const sourceFile = path.join(ROOT, target.source);
    const outputFile = path.join(ogDir, `${target.page}.jpg`);
    if (!fs.existsSync(sourceFile)) {
      console.warn(`Missing OG source: ${target.source}`);
      continue;
    }
    if (!needsRegeneration(sourceFile, outputFile)) continue;
    await sharp(sourceFile)
      .resize(1200, 630, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(outputFile);
    ogGenerated += 1;
  }

  // 5. Homepage hero: replace the ~1.5 MB PNG background with a 1600w WebP.
  const heroSource = path.join(ROOT, 'hero-home-automation-factory.png');
  const heroTarget = path.join(ROOT, 'images', 'hero-home-1600.webp');
  if (fs.existsSync(heroSource) && needsRegeneration(heroSource, heroTarget)) {
    await sharp(heroSource)
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 74, effort: 4 })
      .toFile(heroTarget);
    console.log('Generated images/hero-home-1600.webp');
  }

  console.log(`Covers: ${covers.size} | WebP variants generated: ${generated} (up to date: ${skipped}) | Remote covers localized: ${downloaded} | OG images: ${ogGenerated}`);
  console.log(`Manifest: ${path.relative(ROOT, MANIFEST_PATH)} (${Object.keys(manifest).length} entries)`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});

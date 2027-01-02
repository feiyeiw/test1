const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Terser = require('terser');
const CleanCSS = require('clean-css');
const { generateSitemap } = require('./tools/generate-sitemap');
const { generateRss } = require('./tools/generate-rss');
const { generateLlms } = require('./tools/generate-llms');
// Side-effect requires: rebuild the language pages and the search index.
// The language pages must exist before the sitemap is generated.
require('./tools/generate-language-pages');
require('./tools/generate-search-index');

console.log('Starting build process...');

// Clean or create dist directory
const distDir = 'dist';
if (fs.existsSync(distDir)) {
  console.log('Cleaning dist directory...');
  const files = fs.readdirSync(distDir);
  for (const file of files) {
    const filePath = path.join(distDir, file);
    fs.rmSync(filePath, { recursive: true, force: true });
  }
} else {
  console.log('Creating dist directory...');
  fs.mkdirSync(distDir, { recursive: true });
}

// Files to copy (patterns)
const patterns = [
  '*.html',
  '*.css',
  '*.js',
  '*.svg',
  '*.json',
  '*.ico',
  '*.png',
  '*.jpg',
  '*.jpeg',
  '*.gif',
  '*.webp',
  '*.txt',
  '*.xml'
];

// Files to exclude from dist
const excludeFiles = [
  'build.js',
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'README.md',
  'DEPLOYMENT.md',
  'new_assets_contact_sheet.jpg',
  'hero-contact-automation.webp',
  'acr-system.jpg'
];

// Directories to exclude
const excludeDirs = ['.git', 'node_modules', '.claude', 'dist'];
const preservedStaticDirs = ['blog', 'case', 'cases', 'images', 'videos', 'zh', 'es', 'fr', 'ja', 'ko', 'ar',
  // Standalone business and legal pages added in the 2027-01-02 revision.
  'asrs', 'factory-automation', 'laser-processing', 'coating-printing-converting', 'packaging-bag-making', 'privacy', 'terms'];
const preservedRootFiles = new Set(['_headers', '_redirects', 'favicon.ico']);
const CLOUDFLARE_PAGES_MAX_FILE_BYTES = 25 * 1024 * 1024;

function shouldSkipForPagesLimit(filePath) {
  const size = fs.statSync(filePath).size;
  if (size <= CLOUDFLARE_PAGES_MAX_FILE_BYTES) {
    return false;
  }

  const relativePath = path.relative('.', filePath);
  const sizeMb = (size / (1024 * 1024)).toFixed(1);
  console.warn(`Skipping ${relativePath}: ${sizeMb} MiB exceeds the Cloudflare Pages 25 MiB file limit.`);
  return true;
}

// Function to generate hash from file content
function generateFileHash(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash('md5').update(content).digest('hex').substring(0, 8);
}

// Minify CSS/JS content
async function minifyContent(filePath, content) {
  const ext = path.extname(filePath);
  if (ext === '.js') {
    try {
      const result = await Terser.minify(content.toString(), {
        compress: {
          drop_console: false,
          drop_debugger: true,
          passes: 1
        },
        mangle: true
      });
      if (result.error) {
        console.warn(`Warning: JS minification failed for ${path.basename(filePath)}:`, result.error);
        return content;
      }
      return Buffer.from(result.code);
    } catch (err) {
      console.warn(`Warning: JS minification error for ${path.basename(filePath)}:`, err.message);
      return content;
    }
  } else if (ext === '.css') {
    const result = new CleanCSS({ level: 2 }).minify(content.toString());
    if (result.errors && result.errors.length > 0) {
      console.warn(`Warning: CSS minification failed for ${path.basename(filePath)}:`, result.errors.join(', '));
      return content;
    }
    return Buffer.from(result.styles);
  }
  return content;
}

// Function to copy files matching patterns with hash naming
async function copyFiles(srcDir, destDir) {
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  const fileMap = {};

  for (const entry of entries) {
    if (excludeDirs.includes(entry.name)) {
      continue;
    }

    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      // Always copy functions directory
      if (entry.name === 'functions') {
        console.log(`Copying directory: ${entry.name}`);
        copyDir(srcPath, destPath);
      }
      if (preservedStaticDirs.includes(entry.name)) {
        console.log(`Copying static content directory: ${entry.name}`);
        copyDir(srcPath, destPath);
      }
      // Skip other directories.
    } else {
      // Check if file matches any pattern
      let shouldCopy = false;
      for (const pattern of patterns) {
        if (pattern.startsWith('*')) {
          const ext = pattern.slice(1);
          if (entry.name.endsWith(ext)) {
            shouldCopy = true;
            break;
          }
        }
      }

      if ((shouldCopy || preservedRootFiles.has(entry.name)) && !excludeFiles.includes(entry.name)) {
        if (shouldSkipForPagesLimit(srcPath)) {
          continue;
        }

        const parsedPath = path.parse(entry.name);

        // Determine if file should be hashed
        let finalFileName, finalDestPath;

        if (preservedRootFiles.has(entry.name) ||
            parsedPath.ext === '.html' || parsedPath.ext === '.txt' || parsedPath.ext === '.xml' ||
            (parsedPath.ext === '.json' && (parsedPath.name.startsWith('translations-') || entry.name === 'search-index.json'))) {
          // HTML, robots.txt, sitemap.xml, and translation files keep original names
          finalFileName = entry.name;
          finalDestPath = path.join(destDir, finalFileName);
          console.log(`Copying preserved-name file: ${entry.name}`);
        } else {
          // Generate hash for other files
          const hash = generateFileHash(srcPath);
          finalFileName = `${parsedPath.name}.${hash}${parsedPath.ext}`;
          finalDestPath = path.join(destDir, finalFileName);
          console.log(`Copying file: ${entry.name} -> ${finalFileName}`);
        }

        if (parsedPath.ext === '.js' || parsedPath.ext === '.css') {
          const rawContent = fs.readFileSync(srcPath);
          const minified = await minifyContent(srcPath, rawContent);
          fs.writeFileSync(finalDestPath, minified);
        } else {
          fs.copyFileSync(srcPath, finalDestPath);
        }

        if (entry.name === 'logo.jpg' && finalFileName !== entry.name) {
          fs.copyFileSync(srcPath, path.join(destDir, entry.name));
          console.log('Copying compatibility file: logo.jpg');
        }

        if (entry.name === 'hero-home-automation.webp') {
          fs.copyFileSync(srcPath, path.join(destDir, entry.name));
          fs.copyFileSync(srcPath, path.join(destDir, 'hero-home-automation.7fabe3f3.webp'));
          console.log('Copying compatibility files for homepage hero image');
        }

        // Store mapping for reference updates
        fileMap[entry.name] = finalFileName;
      }
    }
  }

  return fileMap;
}

// Function to copy directory recursively
function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      if (shouldSkipForPagesLimit(srcPath)) {
        continue;
      }
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Function to escape regex special characters
function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Function to update HTML, CSS, and JS files with hashed file names
function getFilesRecursive(dir, extensions) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getFilesRecursive(entryPath, extensions));
    } else if (extensions.includes(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }
  return files;
}

function updateHtmlFiles(distDir, fileMap) {
  const extensions = ['.html', '.css', '.js'];
  const files = getFilesRecursive(distDir, extensions);

  for (const filePath of files) {
      let content = fs.readFileSync(filePath, 'utf8');
      let updated = false;

      // Replace all references to hashed files
      for (const [originalName, hashedName] of Object.entries(fileMap)) {
        // Create regex to match references to original file name
        // Match root-relative, current-directory, and parent-directory asset references.
        const escapedName = escapeRegExp(originalName);
        const regex = new RegExp(
          `(["'\\(])\\s*((?:/|\\./|(?:\\.\\./)+)?)${escapedName}(?=[?#"'\\s>])`,
          'g'
        );
        const newContent = content.replace(regex, `$1$2${hashedName}`);

        if (newContent !== content) {
          content = newContent;
          updated = true;
        }
      }

      if (updated) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`Updated references in ${path.relative(distDir, filePath)}`);
      }
  }
}

function injectArticleHeaderUpgrades(distDir) {
  const files = getFilesRecursive(distDir, ['.html']);
  let ctaAdded = 0;
  let scriptAdded = 0;

  for (const filePath of files) {
    const relativePath = path.relative(distDir, filePath).replace(/\\/g, '/');
    if (!/^(blog|case)\/[^/]+\/index\.html$/.test(relativePath)) continue;

    let content = fs.readFileSync(filePath, 'utf8');
    let updated = false;

    if (!content.includes('class="header-cta"') && content.includes('<div class="header-actions">')) {
      content = content.replace(
        '<div class="header-actions">',
        '<div class="header-actions"><a class="header-cta" href="/contact">Get a Quote</a>',
      );
      ctaAdded += 1;
      updated = true;
    }

    if (!content.includes('site-search.js')) {
      content = content.replace('</body>', '    <script src="/site-search.js" defer></script>\n</body>');
      scriptAdded += 1;
      updated = true;
    }

    if (updated) fs.writeFileSync(filePath, content, 'utf8');
  }

  console.log(`Article header upgrades: ${ctaAdded} CTA links, ${scriptAdded} search scripts injected`);
}

function normalizeStaticPostLogoReferences(distDir) {
  const files = getFilesRecursive(distDir, ['.html']);
  const logoImg = '<img src="/logo.jpg?v=20260710" alt="13ASRS" onerror="this.replaceWith(document.createTextNode(\'13ASRS\'))">';

  for (const filePath of files) {
    const relativePath = path.relative(distDir, filePath).replace(/\\/g, '/');
    if (!/^(blog|case)\//.test(relativePath)) continue;

    let content = fs.readFileSync(filePath, 'utf8');
    const updated = content.replace(
      /<img\s+src=["'](?:\.\.\/\.\.\/|\/)?logo(?:\.[a-f0-9]{8})?\.jpg(?:\?[^"']*)?["']\s+alt=["']13ASRS["'](?:\s+onerror=["'][^"']*["'])?\s*>/gi,
      logoImg
    );

    if (updated !== content) {
      fs.writeFileSync(filePath, updated, 'utf8');
      console.log('Normalized static post logo references in ' + relativePath);
    }
  }
}

function injectRssDiscovery(distDir) {
  const files = getFilesRecursive(distDir, ['.html']);
  const rssLink = '    <link rel="alternate" type="application/rss+xml" title="13ASRS Blog, Case Studies & News" href="https://13asrs.com/rss.xml">';

  for (const filePath of files) {
    let content = fs.readFileSync(filePath, 'utf8');
    if (/type=["']application\/rss\+xml["']/i.test(content)) continue;
    if (!/<\/head>/i.test(content)) continue;

    content = content.replace(/<\/head>/i, rssLink + '\n</head>');
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Added RSS discovery link in ' + path.relative(distDir, filePath));
  }
}

function injectSiteIcons(distDir) {
  const files = getFilesRecursive(distDir, ['.html']);
  const siteIconLink = '    <link rel="icon" href="/logo.jpg" type="image/jpeg">';

  for (const filePath of files) {
    let content = fs.readFileSync(filePath, 'utf8');
    if (/rel=["']icon["'][^>]+href=["']\/logo\.jpg["']/i.test(content) ||
        /href=["']\/logo\.jpg["'][^>]+rel=["']icon["']/i.test(content)) continue;
    if (!/<\/head>/i.test(content)) continue;

    content = content.replace(/<\/head>/i, siteIconLink + '\n</head>');
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Added site icon links in ' + path.relative(distDir, filePath));
  }
}

function verifyStaticPostAssets(distDir) {
  const files = getFilesRecursive(distDir, ['.html']);
  const missing = [];

  for (const filePath of files) {
    const relativePath = path.relative(distDir, filePath).replace(/\\/g, '/');
    if (!/^(blog|case)\//.test(relativePath)) continue;

    const content = fs.readFileSync(filePath, 'utf8');
    for (const match of content.matchAll(/\b(?:href|src)=["'](\/[^"'?#]+\.(?:css|js))(?:[?#][^"']*)?["']/gi)) {
      const assetPath = path.join(distDir, match[1].replace(/^\/+/, ''));
      if (!fs.existsSync(assetPath)) {
        missing.push(`${relativePath}: ${match[1]}`);
      }
    }
  }

  if (missing.length) {
    throw new Error(`Static post assets are missing:\n${missing.join('\n')}`);
  }

  console.log('Verified CSS/JS assets for all static blog and case pages');
}

(async function main() {
  // Keep robots/sitemap/RSS aligned with newly generated static blog and case pages.
  generateSitemap();
  generateRss();
  generateLlms();

  // Copy files from current directory to dist
  console.log('Copying static files...');
  const fileMap = await copyFiles('.', distDir);

  // Add header CTA + site search to article pages before references are hashed
  injectArticleHeaderUpgrades(distDir);

  // Update HTML files with hashed file names
  console.log('Updating HTML files with hashed file names...');
  updateHtmlFiles(distDir, fileMap);
  normalizeStaticPostLogoReferences(distDir);
  injectSiteIcons(distDir);
  injectRssDiscovery(distDir);
  verifyStaticPostAssets(distDir);

  console.log('Build completed successfully!');
  console.log(`Files in ${distDir}:`, fs.readdirSync(distDir));
})();

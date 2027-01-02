#!/usr/bin/env node
/**
 * Assign every blog post to a project-type / application-scenario category.
 *
 * The old blogCategory values were editorial content types (Buyer Guides, Technology
 * Insights, ...). A visitor does not search for a "buyer guide", they search for the
 * project they are planning, so the public category is now derived from the subject
 * of the article and written to content/static-posts/blog-scenarios.json.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(ROOT, 'content/static-posts/generated');
const OUT_PATH = path.join(ROOT, 'content/static-posts/blog-scenarios.json');

const CATEGORIES = [
  { slug: 'automated-warehouses-asrs', label: 'Automated Warehouses (ASRS)', group: 'warehouse', blurb: 'Pallet ASRS, stacker cranes, shuttles, high-bay racking, project planning, cost and acceptance.' },
  { slug: 'goods-to-person-picking', label: 'Goods-to-Person & Bin Picking', group: 'warehouse', blurb: 'Mini load, CTU, ACR and bin robots for high-SKU and e-commerce order picking.' },
  { slug: 'cold-chain-storage', label: 'Cold Chain & Pharma Storage', group: 'warehouse', blurb: 'Temperature-controlled and pharmaceutical warehouses, cold-soak commissioning and energy.' },
  { slug: 'chemical-hazardous-storage', label: 'Chemical & Hazardous Storage', group: 'warehouse', blurb: 'Drum and hazardous material storage, explosion-proof design and safety.' },
  { slug: 'mobile-robots-transport', label: 'Mobile Robots (AGV / AMR / RGV)', group: 'warehouse', blurb: 'Driverless transport between production, storage and dispatch, fleet management and power.' },
  { slug: 'warehouse-software-control', label: 'Warehouse Software (WMS / WCS)', group: 'warehouse', blurb: 'WMS, WCS and MES integration, putaway rules, slotting, bin tracking and scheduling.' },
  { slug: 'laser-cutting-metal', label: 'Laser Cutting & Metal Processing', group: 'production', blurb: '3D and 5-axis laser cutting, structural steel processing and model import.' },
  { slug: 'packaging-bag-making', label: 'Packaging Lines & Bag Making', group: 'production', blurb: 'Cartoning, case packing, bag making, pouch formats and end-of-line palletizing.' },
  { slug: 'electronics-semiconductor', label: 'Electronics & Semiconductor', group: 'production', blurb: 'Reel and tray packaging, MES traceability and electronics factory layouts.' },
  { slug: 'beverage-filling', label: 'Beverage Filling & Bottling', group: 'production', blurb: 'Bottling lines, aseptic and blow-fill-cap technology, beverage factory cost and layout.' },
  { slug: 'food-processing', label: 'Food Processing & Fermentation', group: 'production', blurb: 'Tomato processing, fermentation tanks, CIP cleaning and food factory automation.' },
  { slug: 'coating-printing', label: 'Coating & Printing Lines', group: 'production', blurb: 'Slot die, gravure and comma coating, roll-to-roll web handling, gravure and flexo printing.' },
  { slug: 'battery-new-energy', label: 'Battery & New Energy', group: 'production', blurb: 'Lithium battery and EV cell factories, electrode lines and equipment lists.' },
  { slug: 'motor-transformer-assembly', label: 'Motor & Transformer Assembly', group: 'production', blurb: 'Motor, transformer and EV charger assembly lines, winding machines and line ROI.' },
  { slug: 'aluminum-extrusion', label: 'Aluminum Extrusion', group: 'production', blurb: 'Extrusion press lines, furnaces, energy use and smart aluminum factories.' },
  { slug: 'paper-cup-production', label: 'Paper Cup Production', group: 'production', blurb: 'Paper cup forming lines, sealing, UV sterilization, inspection and cost.' }
];

// Ordered rules, first match wins. Matching runs on the slug and the title only,
// because keyword and equipment lists are noisy.
const RULES = [
  ['cold-chain-storage', /cold[- ]storage|cold[- ]chain|cold soak|perishable|pharmaceutical warehouse|frozen|temperature[- ]controlled/],
  ['chemical-hazardous-storage', /chemical|hazardous|explosion[- ]proof|drum/],
  ['paper-cup-production', /paper[- ]cup/],
  ['aluminum-extrusion', /aluminu?m|extrusion/],
  ['laser-cutting-metal', /laser|structural steel|tekla|h[- ]beam/],
  ['battery-new-energy', /battery|lithium|electrode/],
  ['motor-transformer-assembly', /motor|transformer|winding|ev charger/],
  ['electronics-semiconductor', /reel|tray|electronic|semiconductor/],
  ['coating-printing', /coating|gravure|flexo|rotogravure|printing|web tension|optical film|pvdc/],
  ['packaging-bag-making', /carton|case packing|packaging|bag making|bag[- ]making|pouch|blister|beauty|cosmetic|palletiz/],
  ['beverage-filling', /beverage|bottling|blow[- ]fill[- ]cap|pet preform|drink/],
  ['food-processing', /tomato|fermentation|cip cleaning|paste|juice|sauce|canned|food processing/],
  ['mobile-robots-transport', /\bagv\b|\bamr\b|\brgv\b|unmanned forklift|sliding contact|fleet management|wall[- ]mounted rail/],
  ['warehouse-software-control', /wms|wcs|\bmes\b|putaway|storage location assignment|warehouse automation architecture|bin tracking|bin pool|ai scheduling|smart logistics|slotting|abc analysis/],
  ['goods-to-person-picking', /goods[- ]to[- ]person|\bctu\b|\bacr\b|mini[- ]load|bin robot|tote|high[- ]sku|e-commerce|sorting and packing|picking|129,000|536 bins/],
  ['automated-warehouses-asrs', /asrs|warehouse|stacker crane|shuttle|storage|pallet|forklift|logistics|fulfillment/]
];

// Manual corrections after reviewing the generated assignment.
const OVERRIDES = {
  // ACR (bin robot) projects belong to goods-to-person, not to mobile transport
  'how-a-33-acr-18-amr-warehouse-system-works-step-by-step': 'goods-to-person-picking',
  'how-much-does-a-33-acr-18-amr-automated-warehouse-cost-in-2026': 'goods-to-person-picking',
  'how-to-design-a-high-throughput-asrs-warehouse-with-acr-and-amr-robots': 'goods-to-person-picking',
  'ctu-vs-amr-vs-asrs-which-goods-to-person-system-is-best-for-warehouses': 'goods-to-person-picking',
  // system selection and architecture
  'warehouse-automation-architecture-explained-how-wms-wcs-amr-rgv-and-asrs-work-together': 'warehouse-software-control',
  'acr-vs-amr-vs-stacker-crane-which-warehouse-automation-system-is-best': 'automated-warehouses-asrs',
  'what-is-the-difference-between-acr-amr-and-asrs-systems-in-modern-warehouses': 'automated-warehouses-asrs',
  'amr-vs-acr-in-asrs-systems-which-robot-type-improves-warehouse-efficiency-more': 'automated-warehouses-asrs',
  'how-asrs-warehouse-systems-improve-manufacturing-efficiency-in-automotive-and-electronics-factories': 'automated-warehouses-asrs',
  'multi-aisle-stacker-crane-fleet-and-conveyor-coordination': 'automated-warehouses-asrs',
  // subject fixes
  'electronic-line-shaft-vs-mechanical-shaft-gravure-presses': 'coating-printing',
  'sliding-contact-power-vs-battery-power-warehouse-robots-24-7': 'mobile-robots-transport',
  'fermentation-tank-capacity-vs-filling-line-speed-matching': 'food-processing'
};

function classify(post) {
  const haystack = `${post.urlSlug} ${post.title}`.toLowerCase();
  for (const [slug, pattern] of RULES) {
    if (pattern.test(haystack)) return slug;
  }
  return '';
}

function main() {
  const files = fs.readdirSync(POSTS_DIR).filter(name => name.endsWith('.json')).sort();
  const posts = files
    .map(name => JSON.parse(fs.readFileSync(path.join(POSTS_DIR, name), 'utf8')))
    .filter(post => post.contentType === 'blog');

  const assignment = {};
  const unassigned = [];
  const counts = {};

  for (const post of posts) {
    const slug = OVERRIDES[post.urlSlug] || classify(post);
    if (!slug) {
      unassigned.push(post.urlSlug);
      continue;
    }
    const category = CATEGORIES.find(entry => entry.slug === slug);
    if (!category) throw new Error(`Unknown category ${slug} for ${post.urlSlug}`);
    assignment[post.urlSlug] = { slug: category.slug, label: category.label, group: category.group };
    counts[slug] = (counts[slug] || 0) + 1;
  }

  if (unassigned.length) {
    console.error(`Unassigned posts (${unassigned.length}):`);
    unassigned.forEach(slug => console.error('  ' + slug));
    process.exitCode = 1;
  }

  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    note: 'Project-type / application-scenario categories for blog posts. Generated by tools/build-blog-scenarios.js.',
    categories: CATEGORIES,
    posts: assignment
  };
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  console.log(`Assigned ${Object.keys(assignment).length} blog posts to ${CATEGORIES.length} categories.`);
  CATEGORIES.forEach(category => {
    console.log(`  ${String(counts[category.slug] || 0).padStart(3)}  ${category.label}`);
  });
}

main();

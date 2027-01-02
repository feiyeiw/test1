/**
 * Content-aware enhancements for generated article pages.
 *
 * 1. Topic detection + section plan (tailored headings and order per article)
 * 2. Key parameter extraction for case studies (facts only, taken from the text)
 * 3. Project location support (only when the article states it)
 */

const TOPIC_RULES = [
  {
    key: 'warehouse',
    weight: 3,
    pattern: /\b(asrs|stacker crane|stackers?|shuttle|shuttles|warehouse|storage and retrieval|high-bay|high bay|miniload|mini load|rack|aisle|pallet position|goods-to-person|goods to person|wms|putaway|bin warehouse|cold storage)\b/gi,
  },
  {
    key: 'packaging',
    weight: 3,
    pattern: /\b(packaging|packaging line|bag making|bagging|palletiz\w*|filling|bottling|sealing|vacuum pack\w*|labeling|labelling|carton\w*|weighing|valve bag|reel & tray|reel and tray)\b/gi,
  },
  {
    key: 'production',
    weight: 3,
    pattern: /\b(production line|assembly line|manufacturing cell|process line|smart factory|production automation|processing line|production plant|assembly automation)\b/gi,
  },
  {
    key: 'logistics',
    weight: 3,
    pattern: /\b(conveyor\w*|agv|amr|intralogistics|material flow|transport system|transfer system|sorting|unmanned forklift|rgv|loading|unloading|truck loading)\b/gi,
  },
  {
    key: 'machinery',
    weight: 3,
    pattern: /\b(laser|machining|cnc|printing|coating|laminating|slitting|extrusion|press|machine tool|grinding|cutting|transformer|welding)\b/gi,
  },
];

const DEFAULT_LABELS = {
  summary: 'Summary',
  technology: 'Technology',
  challenge: 'Challenge',
  solution: 'Solution',
  'workflow-layout': 'Workflow & Layout',
  'results-roi': 'Results & ROI',
  'equipment-list': 'Equipment List',
};

const TOPIC_LABELS = {
  warehouse: {
    summary: 'Project Summary',
    technology: 'System Architecture',
    challenge: 'Operational Challenge',
    solution: 'Solution Design',
    'workflow-layout': 'Material Flow & Layout',
    'results-roi': 'Performance & ROI',
    'equipment-list': 'System Components',
  },
  packaging: {
    summary: 'Line Summary',
    technology: 'Machine Configuration',
    challenge: 'Production Challenge',
    solution: 'Solution Design',
    'workflow-layout': 'Process Flow',
    'results-roi': 'Output & Efficiency',
    'equipment-list': 'Equipment Supplied',
  },
  production: {
    summary: 'Project Summary',
    technology: 'Process Technology',
    challenge: 'Production Challenge',
    solution: 'Solution Design',
    'workflow-layout': 'Line Workflow',
    'results-roi': 'Output & Efficiency',
    'equipment-list': 'Equipment Supplied',
  },
  logistics: {
    summary: 'Project Summary',
    technology: 'System Architecture',
    challenge: 'Material Flow Challenge',
    solution: 'Solution Design',
    'workflow-layout': 'Routing & Layout',
    'results-roi': 'Throughput & ROI',
    'equipment-list': 'Equipment Supplied',
  },
  machinery: {
    summary: 'Machine Summary',
    technology: 'Machine Configuration',
    challenge: 'Processing Challenge',
    solution: 'Solution Design',
    'workflow-layout': 'Process Flow',
    'results-roi': 'Output & Efficiency',
    'equipment-list': 'Equipment Supplied',
  },
  general: { ...DEFAULT_LABELS },
};

const BLOG_LABELS = {
  summary: 'At a Glance',
  technology: 'Technologies Covered',
  challenge: 'The Challenge',
  solution: 'Recommended Approach',
  'workflow-layout': 'Process & Layout',
  'results-roi': 'Key Takeaways',
  'equipment-list': 'Equipment Involved',
};

const BLOG_BODY_LABELS = {
  'project-overview-opening': 'Overview',
  'key-points': 'Key Points',
  'implementation-workflow': 'How It Works',
  'customer-value-results': 'Results & Value',
  'conclusion-next-step': 'Conclusion',
};

const DEFAULT_BODY_LABELS = {};

const TOPIC_BODY_LABELS = {
  warehouse: {
    'project-overview-opening': 'Project Background',
    'key-points': 'Key System Features',
    'implementation-workflow': 'How the System Operates',
    'customer-value-results': 'Operational Results',
    'conclusion-next-step': 'Next Step for a Similar Project',
  },
  packaging: {
    'project-overview-opening': 'Line Background',
    'key-points': 'Key Machine Features',
    'implementation-workflow': 'How the Line Operates',
    'customer-value-results': 'Production Results',
    'conclusion-next-step': 'Next Step for a Similar Line',
  },
  production: {
    'project-overview-opening': 'Project Background',
    'key-points': 'Key Line Features',
    'implementation-workflow': 'How the Line Operates',
    'customer-value-results': 'Production Results',
    'conclusion-next-step': 'Next Step for a Similar Project',
  },
  logistics: {
    'project-overview-opening': 'Project Background',
    'key-points': 'Key System Features',
    'implementation-workflow': 'How the Flow Operates',
    'customer-value-results': 'Operational Results',
    'conclusion-next-step': 'Next Step for a Similar Project',
  },
  machinery: {
    'project-overview-opening': 'Machine Background',
    'key-points': 'Key Machine Features',
    'implementation-workflow': 'How the Machine Operates',
    'customer-value-results': 'Production Results',
    'conclusion-next-step': 'Next Step for a Similar Application',
  },
  general: {},
};

const TOPIC_ORDER = {
  warehouse: ['summary', 'challenge', 'solution', 'technology', 'workflow-layout', 'results-roi', 'equipment-list'],
  packaging: ['summary', 'technology', 'workflow-layout', 'challenge', 'solution', 'results-roi', 'equipment-list'],
  production: ['summary', 'challenge', 'solution', 'technology', 'workflow-layout', 'results-roi', 'equipment-list'],
  logistics: ['summary', 'challenge', 'solution', 'technology', 'workflow-layout', 'results-roi', 'equipment-list'],
  machinery: ['summary', 'technology', 'workflow-layout', 'challenge', 'solution', 'results-roi', 'equipment-list'],
  general: ['summary', 'technology', 'challenge', 'solution', 'workflow-layout', 'results-roi', 'equipment-list'],
};

function collectTopicText(post) {
  const parts = [
    post.title,
    post.solution,
    post.solutionLabel,
    post.functionCategory,
    post.functionLabel,
    post.application,
    post.applicationLabel,
    post.industry,
    post.industryLabel,
    post.summary,
    Array.isArray(post.technology) ? post.technology.join(' ') : post.technology,
    post.youtubeUrl ? '' : '',
  ];
  return parts.filter(Boolean).join(' \n ');
}

function detectTopic(post) {
  const title = String(post.title || '');
  const body = collectTopicText(post);
  let best = { key: 'general', score: 0 };

  for (const rule of TOPIC_RULES) {
    const titleHits = (title.match(rule.pattern) || []).length;
    const bodyHits = (body.match(rule.pattern) || []).length;
    const score = titleHits * rule.weight * 2 + bodyHits;
    if (score > best.score) best = { key: rule.key, score };
  }

  return best.score > 0 ? best.key : 'general';
}

function hasNumbers(value) {
  return /\d/.test(String(value || ''));
}

function resolveSectionLabels(post, topic, isCase = true) {
  const topicLabels = TOPIC_LABELS[topic] || TOPIC_LABELS.general;
  const labels = isCase
    ? { ...topicLabels }
    : { ...BLOG_LABELS, technology: topicLabels.technology };
  const bodyLabels = isCase
    ? { ...(TOPIC_BODY_LABELS[topic] || {}) }
    : { ...BLOG_BODY_LABELS };

  // Content-aware adjustments: never promise ROI when no figure is published.
  const results = Array.isArray(post.results) ? post.results : [];
  if (!results.some(hasNumbers) && labels['results-roi'] === 'Performance & ROI') {
    labels['results-roi'] = 'Project Outcomes';
  }
  if (!results.some(hasNumbers) && labels['results-roi'] === 'Throughput & ROI') {
    labels['results-roi'] = 'Project Outcomes';
  }

  const technology = Array.isArray(post.technology) ? post.technology : [];
  if (technology.length && technology.length <= 2) {
    labels.technology = 'Key Technologies';
  }

  // Per-post overrides win over every rule.
  if (post.sectionLabels && typeof post.sectionLabels === 'object') {
    for (const [id, label] of Object.entries(post.sectionLabels)) {
      if (label) labels[id] = String(label);
    }
  }
  if (post.bodySectionLabels && typeof post.bodySectionLabels === 'object') {
    for (const [id, label] of Object.entries(post.bodySectionLabels)) {
      if (label) bodyLabels[id] = String(label);
    }
  }

  return { labels, bodyLabels };
}

function resolveSectionOrder(post, topic, isCase = true) {
  const order = isCase
    ? [...(TOPIC_ORDER[topic] || TOPIC_ORDER.general)]
    : [...TOPIC_ORDER.general];
  const hidden = new Set(Array.isArray(post.hideSections) ? post.hideSections : []);

  if (Array.isArray(post.sectionOrder) && post.sectionOrder.length) {
    const custom = post.sectionOrder.filter(id => typeof id === 'string');
    const rest = order.filter(id => !custom.includes(id));
    return [...custom, ...rest].filter(id => !hidden.has(id));
  }

  return order.filter(id => !hidden.has(id));
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function retitleSectionHtml(html, title) {
  return String(html || '').replace(/<h2>[\s\S]*?<\/h2>/, `<h2>${escapeHtml(title)}</h2>`);
}

function applySectionPlan(sections, plan) {
  const { order, labels, bodyLabels } = plan;
  const byId = new Map(sections.map(section => [section.id, section]));
  const ordered = [];

  for (const id of order) {
    const section = byId.get(id);
    if (!section) continue;
    ordered.push(section);
    byId.delete(id);
  }

  // Body sections (and anything unexpected) keep their own order after the fixed blocks.
  for (const section of byId.values()) ordered.push(section);

  return ordered.map(section => {
    const next = { ...section };
    let title = labels[section.id];
    if (section.source === 'body' && bodyLabels[section.id]) title = bodyLabels[section.id];
    if (title && title !== section.title) {
      next.title = title;
      if (next.html) next.html = retitleSectionHtml(next.html, title);
    }
    return next;
  });
}

function renderSpecTableHtml(numericRows, taxonomyRows) {
  const rows = [...taxonomyRows, ...numericRows];
  if (!rows.length) return '';
  const body = rows
    .map(row => `<tr><th scope="row">${escapeHtml(row.label)}</th><td>${escapeHtml(row.value)}</td></tr>`)
    .join('');
  return `<section class="article-section spec-section" id="key-parameters"><h2>Key Parameters</h2><table class="spec-table"><tbody>${body}</tbody></table><p class="spec-note">Figures are taken from the published project description. Ask us for the full technical datasheet and layout drawing.</p></section>`;
}

/* ------------------------------------------------------------------ */
/* Key parameters                                                     */
/* ------------------------------------------------------------------ */

const NUM_SOURCE = '(?<num>\\d{1,3}(?:[ ,]\\d{3})+|\\d+(?:\\.\\d+)?)';

const NUMERIC_RULES = [
  {
    label: 'Pallet positions',
    template: '{NUM}\\s*(?:pallet\\s*(?:positions|locations|places|slots)|pallets?\\s*(?:positions|locations))',
    flags: 'i',
  },
  {
    label: 'Storage locations',
    template: '{NUM}\\s*(?:storage\\s+)?(?:locations|slots|places)\\b',
    flags: 'i',
  },
  {
    label: 'Storage units',
    template: '{NUM}\\s*(?:bins|totes|cartons|boxes|containers)\\b(?!\\s*(?:\\/|per\\s))',
    flags: 'i',
  },
  {
    label: 'SKU count',
    template: '{NUM}\\s*SKUs?\\b',
    flags: 'i',
  },
  {
    label: 'Floor area',
    template: '{NUM}\\s*(?:㎡|m²|square\\s+met(?:er|re)s?|sqm)',
    flags: 'i',
  },
  {
    label: 'Building height',
    template: '{NUM}\\s*-?\\s*(?:m|met(?:er|re)s?)(?![\\/a-z0-9])[^.]{0,25}\\b(?:high|tall|height|high-bay|high bay)',
    flags: 'i',
    format: match => `${normalizeNumber(match.groups.num)} m`,
  },
  {
    label: 'Aisle / line length',
    template: '{NUM}\\s*-?\\s*(?:m|met(?:er|re)s?)(?![\\/a-z0-9])[^.]{0,25}\\b(?:long|length|aisle)',
    flags: 'i',
    format: match => `${normalizeNumber(match.groups.num)} m`,
  },
  {
    label: 'Machine speed',
    template: '{NUM}\\s*(?:BPM|bags?\\s*per\\s*minute|bags?\\/min)\\b',
    flags: 'i',
  },
  {
    label: 'Throughput',
    template: '{NUM}\\s*(?:pallets?|bags?|reels?|totes?|bins?|cases?|units?|cycles?|trips?|loads?|tasks?|orders?|tons?|t)\\s*(?:per|\\/)\\s*(?:hour|hr|h|minute|min|day|shift)\\b',
    flags: 'i',
  },
  {
    label: 'Load capacity',
    template: '{NUM}\\s*kg\\b',
    flags: 'i',
  },
  {
    label: 'Operating temperature',
    template: '(?<![±+\\d])[-−]?{NUM}\\s*°\\s*C\\b',
    flags: '',
    format: match => {
      const value = Number(String(match.groups.num).replace(/[\s,]/g, ''));
      if (!Number.isFinite(value) || value > 60) return '';
      const negative = /^[-−]/.test(match[0]);
      return `${negative ? '-' : ''}${normalizeNumber(match.groups.num)} °C`;
    },
  },
  {
    label: 'Power rating',
    template: '{NUM}\\s*(?:kW|KW)\\b',
    flags: '',
  },
  {
    label: 'Laser power',
    template: '{NUM}\\s*W\\b(?!\\s*(?:h|att|atts))',
    flags: 'i',
  },
  {
    label: 'Positioning accuracy',
    template: '±\\s*{NUM}\\s*mm\\b',
    flags: 'i',
  },
  {
    label: 'Travel speed',
    template: '{NUM}\\s*m\\/min\\b',
    flags: 'i',
  },
  {
    label: 'Cycle time',
    template: '{NUM}\\s*(?:s|sec|seconds?)\\s*(?:per\\s*)?(?:cycle|operation)\\b',
    flags: 'i',
  },
  {
    label: 'Operation time',
    template: '{NUM}\\s*-?\\s*(?:minute|min)s?\\b[^.]{0,25}\\b(?:unload|load|cycle|operation|truck|container)',
    flags: 'i',
    format: match => `${normalizeNumber(match.groups.num)} minutes`,
  },
  {
    label: 'Dimensions',
    template: '{NUM}\\s*[×x]\\s*{NUM}(?:\\s*[×x]\\s*{NUM})?\\s*(?:mm|m)\\b',
    flags: 'i',
  },
  {
    label: 'Storage configuration',
    template: '{NUM}\\s+(?:levels?|aisles?|rows?|bays?|floors?|storeys?|stories)\\b',
    flags: 'i',
  },
  {
    label: 'Equipment count',
    template: '{NUM}\\s+(?:stacker cranes?|shuttle robots?|four-way shuttles?|shuttles?|palletizing robots?|robots?|palletizers?|sorting stations?|conveyors?|cranes?|machines?|production lines?)\\b',
    flags: 'i',
  },
  {
    label: 'Measured improvement',
    template: '{NUM}\\s*%\\s*(?:increase|reduction|improvement|faster|higher|lower|saving|savings|less|more)\\b',
    flags: 'i',
  },
  {
    label: 'Measured improvement',
    template: '(?:reduc\\w+|increas\\w+|improv\\w+|cut|save\\w*|boost\\w*)\\s+(?:by\\s+)?{NUM}\\s*%',
    flags: 'i',
  },
];

const NUM_PLAIN = '(?:\\d{1,3}(?:[ ,]\\d{3})+|\\d+(?:\\.\\d+)?)';

const NUMERIC_PATTERNS = NUMERIC_RULES.map(rule => ({
  label: rule.label,
  format: rule.format,
  pattern: new RegExp(
    rule.template.replace('{NUM}', NUM_SOURCE).replace(/\{NUM\}/g, NUM_PLAIN),
    rule.flags,
  ),
}));

const STORAGE_LABELS = new Set(['Pallet positions', 'Storage locations', 'Storage units', 'SKU count']);

function numericValue(raw) {
  const digits = String(raw || '').replace(/[\s,]/g, '');
  const value = Number(digits);
  return Number.isFinite(value) ? value : NaN;
}

function pickBestMatch(rule, text) {
  const global = new RegExp(rule.pattern.source, rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`);
  let best = null;
  let match;
  while ((match = global.exec(text)) !== null) {
    const raw = match.groups && match.groups.num ? match.groups.num : match[0];
    const value = numericValue(raw);
    if (!Number.isFinite(value)) continue;
    if (STORAGE_LABELS.has(rule.label) && /\./.test(String(raw))) continue; // capacity figures are whole numbers
    if (!best || value > best.value) best = { match, value };
    if (match.index === global.lastIndex) global.lastIndex += 1;
  }
  return best ? best.match : null;
}

function normalizeNumber(raw) {
  const digits = String(raw || '').replace(/[\s,]/g, '');
  if (!/^\d+(\.\d+)?$/.test(digits)) return String(raw || '').trim();
  const [int, dec] = digits.split('.');
  const withCommas = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec ? `${withCommas}.${dec}` : withCommas;
}

function normalizeValue(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function buildSearchText(post) {
  const parts = [
    post.title,
    post.summary,
    Array.isArray(post.technology) ? post.technology.join(' ') : post.technology,
    Array.isArray(post.results) ? post.results.join(' ') : post.results,
    Array.isArray(post.equipmentList) ? post.equipmentList.join(' ') : post.equipmentList,
    post.layoutWorkflow,
    post.solutionDetail,
    post.contentHtml,
  ];
  return parts
    .filter(Boolean)
    .join(' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ');
}

function extractSpecRows(post) {
  const text = buildSearchText(post);
  const rows = [];
  const usedLabels = new Set();
  const usedValues = new Set();
  const usedStorageNumbers = new Set();

  for (const rule of NUMERIC_PATTERNS) {
    if (usedLabels.has(rule.label)) continue;
    const match = STORAGE_LABELS.has(rule.label) ? pickBestMatch(rule, text) : rule.pattern.exec(text);
    if (!match) continue;

    let value = rule.format ? rule.format(match) : match[0];
    value = String(value || '')
      .replace(/\s+/g, ' ')
      .replace(/(\d)\s+(\d{3})(?!\d)/g, '$1,$2')
      .trim();
    if (!value || value.length > 60) continue;

    const valueKey = normalizeValue(value);
    if (usedValues.has(valueKey)) continue;

    if (STORAGE_LABELS.has(rule.label)) {
      const numberKey = normalizeNumber(match.groups && match.groups.num ? match.groups.num : value);
      if (usedStorageNumbers.has(numberKey)) continue;
      usedStorageNumbers.add(numberKey);
    }

    usedLabels.add(rule.label);
    usedValues.add(valueKey);
    rows.push({ label: rule.label, value });
    if (rows.length >= 10) break;
  }

  return rows;
}

function buildTaxonomyRows(post) {
  const rows = [];
  const push = (label, value) => {
    if (value) rows.push({ label, value: String(value) });
  };

  push('Industry', post.industryLabel || post.industry);
  push('Function', post.functionLabel || post.functionCategory);
  push('Application', post.applicationLabel || post.application);
  push('System type', post.solutionLabel || post.solution);
  push('Project location', post.countryLabel || post.country);
  push('Project date', post.date);

  return rows;
}

module.exports = {
  DEFAULT_LABELS,
  BLOG_LABELS,
  BLOG_BODY_LABELS,
  TOPIC_LABELS,
  TOPIC_BODY_LABELS,
  TOPIC_ORDER,
  detectTopic,
  resolveSectionLabels,
  resolveSectionOrder,
  applySectionPlan,
  renderSpecTableHtml,
  retitleSectionHtml,
  extractSpecRows,
  buildTaxonomyRows,
  buildSearchText,
};

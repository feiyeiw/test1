#!/usr/bin/env python3
"""Apply the audited quick-win edits to the eight main pages.

- Item 2: header CTA button + hero CTA row
- Item 3: remove the CMS-leak copy on /blog and the duplicated paragraph on /contact
- Item 4: Open Graph + Twitter cards on all eight main pages
- Item 1: pagination hosts for /blog and /case-studies
- Item 8: load the site search script

The script is idempotent: every edit checks for its own marker first.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://13asrs.com"

PAGES = {
    "index": {
        "file": "index.html",
        "og_image": "images/og/index.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Get a Project Consultation"),
            ("btn-outline", "/case-studies", "Explore Case Studies"),
        ],
    },
    "about": {
        "file": "about.html",
        "og_image": "images/og/about.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Discuss Your Project"),
            ("btn-outline", "/case-studies", "See Project References"),
        ],
    },
    "solutions": {
        "file": "solutions.html",
        "og_image": "images/og/solutions.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Discuss Your Requirements"),
            ("btn-outline", "/case-studies", "See Related Projects"),
        ],
    },
    "industries": {
        "file": "industries.html",
        "og_image": "images/og/industries.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Discuss Your Industry"),
            ("btn-outline", "/case-studies", "See Industry Projects"),
        ],
    },
    "case-studies": {
        "file": "case-studies.html",
        "og_image": "images/og/case-studies.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Request a Similar Project Assessment"),
            ("btn-outline", "/solutions", "Explore Solutions"),
        ],
    },
    "blog": {
        "file": "blog.html",
        "og_image": "images/og/blog.jpg",
        "hero_cta": [
            ("btn-industrial", "/contact", "Ask Our Engineers"),
            ("btn-outline", "/case-studies", "See Real Projects"),
        ],
    },
    "contact": {
        "file": "contact.html",
        "og_image": "images/og/contact.jpg",
        "hero_cta": [
            ("btn-industrial", "#contactInquiryForm", "Send Your Project Brief"),
        ],
    },
    "asrs-cost": {
        "file": "asrs-cost.html",
        "og_image": "images/og/asrs-cost.jpg",
        "hero_cta": None,  # already has two CTAs
    },
}

HEADER_CTA = '<a class="header-cta" href="/contact">Get a Quote</a>'
SEARCH_SCRIPT = '<script src="site-search.js" defer></script>'


def find_div_span(html: str, div_id: str):
    """Return (start, end) of the div element with the given id, counting nested divs."""
    match = re.search(r'<div\b(?=[^>]*\bid=["\']%s["\'])[^>]*>' % re.escape(div_id), html, re.I)
    if not match:
        return None
    pattern = re.compile(r'</?div\b[^>]*>', re.I)
    pattern.search(html, match.end())
    depth = 1
    pos = match.end()
    while True:
        found = pattern.search(html, pos)
        if not found:
            return None
        if found.group(0).startswith('</'):
            depth -= 1
            if depth == 0:
                return match.start(), found.end()
        else:
            depth += 1
        pos = found.end()


def read_meta(html: str, pattern: str) -> str:
    found = re.search(pattern, html, re.I | re.S)
    return found.group(1).strip() if found else ""


def apply_og_tags(html: str, page: str, config: dict) -> str:
    if 'property="og:title"' in html:
        return html
    title = read_meta(html, r'<title>(.*?)</title>')
    description = read_meta(html, r'<meta name="description" content="(.*?)"')
    canonical = read_meta(html, r'<link rel="canonical" href="(.*?)"') or f"{SITE}/{page}"
    image = f"{SITE}/{config['og_image']}"
    block = f'''    <meta property="og:type" content="website">
    <meta property="og:site_name" content="13ASRS">
    <meta property="og:title" content="{title}">
    <meta property="og:description" content="{description}">
    <meta property="og:url" content="{canonical}">
    <meta property="og:image" content="{image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{title}">
    <meta name="twitter:description" content="{description}">
    <meta name="twitter:image" content="{image}">
'''
    return html.replace('</head>', block + '</head>', 1)


def apply_header_cta(html: str) -> str:
    if 'class="header-cta"' in html:
        return html
    match = re.search(r'(<div class="header-actions">)', html)
    if not match:
        raise SystemExit('header-actions not found')
    return html[:match.end()] + HEADER_CTA + html[match.end():]


def apply_hero_cta(html: str, buttons) -> str:
    if not buttons or 'class="hero-cta-row"' in html:
        return html
    match = re.search(r'<section[^>]*class="[^"]*page-hero[^"]*"[^>]*>(.*?)</section>', html, re.S)
    if not match:
        return html
    section = match.group(0)
    links = ''.join(f'<a class="{cls}" href="{href}">{label}</a>' for cls, href, label in buttons)
    row = f'<div class="btn-row hero-cta-row">{links}</div>'
    # insert after the last paragraph of the hero container
    last_p = section.rfind('</p>')
    if last_p == -1:
        return html
    updated = section[:last_p + 4] + row + section[last_p + 4:]
    return html[:match.start()] + updated + html[match.end():]


def apply_search_script(html: str) -> str:
    if 'site-search.js' in html:
        return html
    return html.replace('</body>', f'    {SEARCH_SCRIPT}\n</body>', 1)


def insert_after_div(html: str, div_id: str, markup: str) -> str:
    span = find_div_span(html, div_id)
    if span is None:
        raise SystemExit(f'{div_id} not found')
    return html[:span[1]] + markup + html[span[1]:]


def main() -> None:
    for page, config in PAGES.items():
        path = ROOT / config["file"]
        html = path.read_text(encoding='utf-8')
        original = html

        html = apply_og_tags(html, page, config)
        html = apply_header_cta(html)
        html = apply_hero_cta(html, config["hero_cta"])
        html = apply_search_script(html)

        if page == "blog":
            html = html.replace(
                '<p>Browse published automation articles from the CMS. Drafts stay hidden until they are published from the admin panel.</p>',
                '<p>Every article here comes from a real 13ASRS project video or an engineering question our customers ask before they invest, written to be useful whether you are comparing technologies or preparing an RFQ.</p>',
            )
            if 'id="blogPagination"' not in html:
                html = insert_after_div(html, 'blogListContainer', '\n                <div id="blogPagination"></div>')

        if page == "contact":
            duplicate = '<p>After reviewing your requirements, we can recommend relevant technologies, project references, implementation approaches, and next-step recommendations tailored to your application.</p>'
            html = html.replace(duplicate, '')

        if page == "case-studies":
            if 'id="casePagination"' not in html:
                html = insert_after_div(html, 'caseGrid', '\n                <div id="casePagination" class="case-pagination-host"></div>')

        if html != original:
            path.write_text(html, encoding='utf-8')
            print(f'updated {config["file"]}')
        else:
            print(f'unchanged {config["file"]}')


if __name__ == '__main__':
    main()

/**
 * Global middleware for all API routes
 * Handles legacy public URLs, CORS, and common headers.
 */

const LEGACY_PAGE_TARGETS = new Map([
    ['solutions.html', '/solutions'],
    ['industries.html', '/industries'],
    ['case-studies.html', '/case-studies'],
    ['blog.html', '/blog'],
    ['about.html', '/about'],
    ['contact.html', '/contact'],
    ['services.html', '/solutions'],
    ['insights.html', '/blog'],
    ['asrs-landing.html', '/solutions'],
    ['asrs-cost.html', '/asrs-cost'],
    ['asrs-design.html', '/blog/asrs-warehouse-design-guide-2026-how-ai-scheduling-systems-improve-1-000-operations-per-hour-efficiency/'],
    ['case-automotive.html', '/case/fully-automated-motor-assembly-line-complete-industrial-case-study/'],
    ['case-ecommerce.html', '/case/4-aisle-mini-load-asrs-warehouse-high-sku-automated-storage-and-goods-to-person-picking-solution/'],
    ['case-miniload.html', '/case/4-aisle-mini-load-asrs-warehouse-high-sku-automated-storage-and-goods-to-person-picking-solution/'],
    ['case-pharma.html', '/case/asrs-warehouse-industry-applications-case-study-how-manufacturing-e-commerce-pharma-food-industries-benefit-from-automated-storage-systems/'],
]);

const LEGACY_BLOG_DETAIL_TARGETS = new Map([
    ['1780748944138-9969945d-3a42-4cac-a742-f5ecf7d5e663', '/blog/how-to-build-an-automated-cold-storage-warehouse-shuttle-asrs-cold-warehouse-project-guide/'],
    ['1780980827480-3a6029a1-6d64-445d-9e4e-0a37fe6bc0de', '/case/how-does-a-42-stacker-crane-asrs-warehouse-work-large-scale-automated-storage-and-retrieva/'],
    ['1780981364211-727b393d-6e6d-442d-b9c5-d7daac6b8224', '/case/cold-storage-asrs-upgrade-case-study-7-000-pallet-positions-at-25-c-automated-warehouse/'],
    ['1780988234958-85965296-5cfc-4fe2-9911-e3033ade26ba', '/case/tomato-paste-canned-tomato-production-line-fully-automated-food-processing-filling-packaging-asrs-system/'],
]);

// Clean detail URLs that were retired. Their topic is covered by a live page,
// so the authority is passed on instead of being dropped with a 404/410.
const RETIRED_CLEAN_TARGETS = new Map([
    ['/case/4-aisle-mini-load-asrs-warehouse-automation-system-for-high-sku-storage-and-fast-picking', '/case/4-aisle-mini-load-asrs-warehouse-high-sku-automated-storage-and-goods-to-person-picking-solution/'],
    ['/blog/how-much-does-a-mini-load-asrs-warehouse-cost-investment-guide-for-high-sku-warehouses', '/blog/how-much-does-a-mini-load-asrs-cost-complete-investment-guide-for-automated-bin-storage-systems/'],
    ['/blog/top-5-warehouse-problems-solved-by-ctu-goods-to-person-automation', '/blog/goods-to-person-picking-system-explained-how-automated-warehouses-improve-order-efficiency/'],
    ['/blog/goods-to-person-system-explained-why-manual-picking-is-no-longer-competitive', '/blog/goods-to-person-picking-system-explained-how-automated-warehouses-improve-order-efficiency/'],
    ['/blog/manual-picking-vs-goods-to-person-asrs-which-warehouse-model-is-more-profitable', '/blog/goods-to-person-picking-system-explained-how-automated-warehouses-improve-order-efficiency/'],
    ['/blog/how-goods-to-person-systems-increase-picking-efficiency-by-300-in-e-commerce-warehouses', '/blog/goods-to-person-picking-system-explained-how-automated-warehouses-improve-order-efficiency/'],
    ['/blog/is-a-33-acr-18-amr-automated-warehouse-worth-the-investment', '/blog/is-a-fully-automated-asrs-warehouse-worth-the-investment-roi-cost-long-term-benefits/'],
    ['/blog/why-vacuum-packaging-is-critical-for-electronics-manufacturing', '/blog/what-is-reel-tray-packaging-automation-in-electronics-manufacturing/'],
    ['/blog/future-of-tray-and-reel-packaging-automation-mes-ai-and-fully-unmanned-packaging-lines-in-semiconductor-electronics-manufacturing', '/blog/what-is-reel-tray-packaging-automation-in-electronics-manufacturing/'],
    ['/blog/how-fast-can-a-complete-cartoning-and-case-packing-line-improve-production-efficiency', '/blog/how-much-does-a-complete-cartoning-and-case-packing-line-cost-in-2026/'],
    ['/blog/mini-load-asrs-applications-best-warehouse-automation-solution-for-e-commerce-and-spare-parts-storage', '/blog/how-to-design-a-high-sku-automated-warehouse-with-mini-load-asrs/'],
    ['/blog/mini-load-asrs-vs-shuttle-system-which-solution-fits-high-sku-warehouses-better', '/blog/mini-load-asrs-vs-traditional-warehouse-why-high-sku-warehouses-are-moving-toward-automation/'],
    ['/blog/complete-asrs-workflow-explained-step-by-step-from-production-to-automated-storage', '/blog/how-to-design-a-complete-asrs-warehouse-workflow-with-amr-rgv-stacker-cranes/'],
    ['/blog/asrs-warehouse-cost-breakdown-how-much-does-a-108-amr-46-acr-system-really-cost', '/blog/how-much-does-a-complete-asrs-warehouse-system-cost/'],
    ['/case/industrial-tomato-processing-production-line-full-system-case-study', '/case/tomato-paste-canned-tomato-production-line-fully-automated-food-processing-filling-packaging-asrs-system/'],
]);

function getLegacyRoute(pathname, searchParams = new URLSearchParams()) {
    const normalizedPath = pathname.replace(/\/{2,}/g, '/');
    const solutionValues = searchParams.getAll('solution');

    const retiredTarget = RETIRED_CLEAN_TARGETS.get(normalizedPath.replace(/\/+$/, '').toLowerCase());
    if (retiredTarget) {
        return { status: 301, target: retiredTarget };
    }

    if (/^\/case-studies(?:\.html)?\/?$/i.test(normalizedPath) &&
        solutionValues.length > 0 &&
        solutionValues.every(value => value === 'production-line')) {
        const targetParams = new URLSearchParams(searchParams);
        targetParams.delete('solution');
        const query = targetParams.toString();
        return { status: 301, target: `/case-studies${query ? `?${query}` : ''}` };
    }

    if (/^\/blog-detail(?:\.html)?\/?$/i.test(normalizedPath)) {
        const legacyIds = searchParams.getAll('id');
        const redirectTarget = legacyIds.length === 1
            ? LEGACY_BLOG_DETAIL_TARGETS.get(legacyIds[0])
            : null;
        if (redirectTarget) return { status: 301, target: redirectTarget };
        return { status: 410 };
    }

    if (/^\/cases\/?$/i.test(normalizedPath)) {
        return { status: 301, target: '/case-studies' };
    }

    if (/^\/cases\//i.test(normalizedPath) ||
        /^\/archive\/legacy-static-pages\/(?:blog|cases)\//i.test(normalizedPath)) {
        return { status: 410 };
    }

    if (/^\/asrs-cost\.html\/?$/i.test(normalizedPath)) {
        return { status: 301, target: LEGACY_PAGE_TARGETS.get('asrs-cost.html') };
    }

    if (!/^\/(?:blog|case)\//i.test(normalizedPath) || !/\.html\/?$/i.test(normalizedPath)) {
        return null;
    }

    const segments = normalizedPath.split('/').filter(Boolean);
    const fileName = segments.at(-1).toLowerCase();

    if (fileName === 'index.html') {
        return segments.length === 3
            ? { status: 301, target: `/${segments[0]}/${segments[1]}/` }
            : { status: 410 };
    }

    const redirectTarget = LEGACY_PAGE_TARGETS.get(fileName);

    if (redirectTarget) {
        return { status: 301, target: redirectTarget };
    }

    // Detail pages live at /blog/<slug>/ and /case/<slug>/. The historical
    // .html form of the SAME article must forward its authority to the live
    // page, so resolve it against the real asset before deciding. Only genuinely
    // orphaned .html URLs are retired with 410.
    const slug = fileName.replace(/\.html$/i, '');
    if (segments.length === 2 && slug) {
        return { status: 301, target: `/${segments[0]}/${slug}/`, verifyAsset: true };
    }

    return { status: 410 };
}

function legacyGoneResponse(request) {
    const headers = {
        'Cache-Control': 'public, max-age=86400',
        'Content-Type': 'text/html; charset=UTF-8',
        'X-Robots-Tag': 'noindex, follow',
    };
    const body = request.method === 'HEAD'
        ? null
        : '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Page removed | 13ASRS</title><body><h1>This page is no longer available.</h1><p><a href="/blog">Browse current articles</a> or <a href="/case-studies">view case studies</a>.</p></body></html>';

    return new Response(body, { status: 410, headers });
}

export async function onRequest(context) {
    const { request, next, env } = context;

    if (request.method === 'GET' || request.method === 'HEAD') {
        const url = new URL(request.url);

        // Canonical host: everything on www goes to the apex domain.
        if (url.hostname.toLowerCase() === 'www.13asrs.com') {
            url.hostname = '13asrs.com';
            url.protocol = 'https:';
            url.port = '';
            return Response.redirect(url.toString(), 301);
        }

        const legacyRoute = getLegacyRoute(url.pathname, url.searchParams);

        if (legacyRoute?.target) {
            const destination = new URL(legacyRoute.target, url.origin);

            if (legacyRoute.verifyAsset) {
                let live = false;
                try {
                    const probe = await env.ASSETS.fetch(new Request(destination.toString(), { method: 'GET' }));
                    live = probe.status === 200;
                } catch (err) {
                    live = false;
                }
                if (!live) {
                    return legacyGoneResponse(request);
                }
            }

            return Response.redirect(destination.toString(), legacyRoute.status);
        }
        if (legacyRoute?.status === 410) {
            return legacyGoneResponse(request);
        }
    }

    // Set CORS headers for all responses
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400', // 24 hours
    };

    // Handle OPTIONS request for CORS preflight
    if (request.method === 'OPTIONS') {
        return new Response(null, {
            status: 204,
            headers: corsHeaders
        });
    }

    // Process the request
    const response = await next();

    // Add CORS headers to the response
    for (const [key, value] of Object.entries(corsHeaders)) {
        response.headers.set(key, value);
    }

    return response;
}

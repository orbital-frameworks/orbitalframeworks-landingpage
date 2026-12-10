import {
  isTunnelOrInfraPath,
  prefersMarkdown,
} from '../scripts/edge/cloudflare-worker-content-negotiation.js'

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

function applySecurityHeaders(headers) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value)
    }
  }
}

function ensureVaryAccept(headers) {
  const currentVary = headers.get('Vary')
  if (!currentVary) {
    headers.set('Vary', 'Accept')
    return
  }
  const hasAccept = currentVary
    .split(',')
    .some((entry) => entry.trim().toLowerCase() === 'accept')
  if (!hasAccept) {
    headers.set('Vary', `${currentVary}, Accept`)
  }
}

async function fetchStaticAsset(context, assetPath) {
  const assetUrl = new URL(assetPath, context.request.url)
  if (context.env?.ASSETS && typeof context.env.ASSETS.fetch === 'function') {
    return context.env.ASSETS.fetch(new Request(assetUrl, { method: context.request.method }))
  }
  return fetch(assetUrl)
}

/**
 * Cloudflare Pages Functions Middleware:
 * - Preserves /api/* and /mcp, /healthz, /.well-known/* untouched.
 * - Negotiates Accept: text/markdown on '/' and '/index.html' -> '/index.md' (200).
 * - Negotiates Accept: text/markdown on 404 responses -> '/404.md' (404).
 * - Guarantees Vary: Accept and security headers parity with public/_headers.
 */
export async function onRequest(context) {
  const { request, env } = context
  const url = new URL(request.url)

  // Keep tunnel and infra paths completely untouched.
  if (isTunnelOrInfraPath(url.pathname)) {
    return context.next()
  }

  // Let dedicated Pages Functions handle /api/* and ensure security + no-store headers
  // (Cloudflare Pages _headers only applies to static asset responses).
  if (url.pathname.startsWith('/api/')) {
    const apiResponse = await context.next()
    const headers = new Headers(apiResponse.headers)
    applySecurityHeaders(headers)
    if (!headers.has('Cache-Control')) {
      headers.set('Cache-Control', 'no-store')
    }
    return new Response(apiResponse.body, {
      status: apiResponse.status,
      statusText: apiResponse.statusText,
      headers,
    })
  }

  // Never negotiate non-GET/HEAD requests.
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return context.next()
  }

  const accept = request.headers.get('accept') || ''
  const wantsMarkdown = prefersMarkdown(accept)
  const siteOrigin = (env?.SITE_ORIGIN || 'https://orbitalframeworks.dev').replace(/\/$/, '')

  // Route 1: Homepage Markdown negotiation
  if (wantsMarkdown && (url.pathname === '/' || url.pathname === '/index.html')) {
    const mdResponse = await fetchStaticAsset(context, '/index.md')
    if (mdResponse.ok) {
      const headers = new Headers(mdResponse.headers)
      headers.set('Content-Type', 'text/markdown; charset=utf-8')
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=300')
      ensureVaryAccept(headers)
      applySecurityHeaders(headers)
      return new Response(request.method === 'HEAD' ? null : mdResponse.body, {
        status: 200,
        statusText: 'OK',
        headers,
      })
    }
  }

  // Pass through to static Pages asset
  const response = await context.next()

  // Route 2: 404 Markdown negotiation
  if (response.status === 404 && wantsMarkdown) {
    const notFoundResponse = await fetchStaticAsset(context, '/404.md')
    const body = notFoundResponse.ok
      ? await notFoundResponse.text()
      : `# 404 Not Found\n\nRecurso no encontrado. Ver ${siteOrigin}/llms.txt`
    const headers = new Headers({
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vary': 'Accept',
    })
    applySecurityHeaders(headers)
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 404,
      statusText: 'Not Found',
      headers,
    })
  }

  // Ensure security headers, HTML cache revalidation, and Vary: Accept parity
  const headers = new Headers(response.headers)
  applySecurityHeaders(headers)
  ensureVaryAccept(headers)
  const contentType = (headers.get('Content-Type') || '').toLowerCase()
  if (contentType.includes('text/html') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=300')
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { onRequest as middlewareOnRequest } from '../functions/_middleware.js'
import { onRequest as telemetryOnRequest } from '../functions/api/telemetry.js'
import { onRequest as leadIntakeOnRequest } from '../functions/api/lead-intake.js'

const root = resolve(process.cwd())
const distDir = process.env.DIST_DIR ? resolve(root, process.env.DIST_DIR) : join(root, 'dist')

test('1. public/_headers and dist/_headers have full parity with customHttp.yml', () => {
  const publicHeaders = readFileSync(join(root, 'public/_headers'), 'utf8')
  const distHeadersPath = join(distDir, '_headers')
  assert.ok(existsSync(distHeadersPath), 'dist/_headers must be emitted by build')
  const distHeaders = readFileSync(distHeadersPath, 'utf8')
  assert.equal(distHeaders, publicHeaders, 'dist/_headers must match public/_headers')

  const requiredLines = [
    'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: SAMEORIGIN',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Permissions-Policy: camera=(), microphone=(), geolocation=()',
    'Cache-Control: public, max-age=0, must-revalidate, s-maxage=300',
    'Vary: Accept',
    '/*.md',
    'Content-Type: text/markdown; charset=utf-8',
    '/assets/*',
    'Cache-Control: public, max-age=31536000, immutable',
    '/portfolio/*',
    'Cache-Control: public, max-age=86400, s-maxage=31536000',
    '/sitemap.xml',
    '/robots.txt',
    '/llms.txt',
    'Content-Type: text/plain; charset=utf-8',
    'Cache-Control: public, max-age=3600, s-maxage=3600',
  ]
  for (const line of requiredLines) {
    assert.ok(publicHeaders.includes(line), `public/_headers must include: ${line}`)
  }
  assert.ok(!publicHeaders.includes('**/*'), 'Cloudflare Pages _headers must use /* not Amplify **/* globstar')
})

test('2. public/_routes.json and dist/_routes.json exclude static assets and infra paths', () => {
  const routesRaw = readFileSync(join(root, 'public/_routes.json'), 'utf8')
  const distRoutesPath = join(distDir, '_routes.json')
  assert.ok(existsSync(distRoutesPath), 'dist/_routes.json must be emitted by build')
  assert.equal(readFileSync(distRoutesPath, 'utf8'), routesRaw)

  const routes = JSON.parse(routesRaw)
  assert.equal(routes.version, 1)
  assert.deepEqual(routes.include, ['/*'])
  for (const excluded of ['/assets/*', '/portfolio/*', '/fonts/*', '/mcp', '/mcp/*', '/healthz', '/healthz/*', '/.well-known', '/.well-known/*']) {
    assert.ok(routes.exclude.includes(excluded), `_routes.json must exclude ${excluded}`)
  }
})

test('3. Cloudflare Pages Function /api/telemetry handles GET, OPTIONS, and POST', async () => {
  const getRes = await telemetryOnRequest({
    request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'GET' }),
    env: {},
  })
  assert.equal(getRes.status, 200)
  const getBody = await getRes.json()
  assert.equal(getBody.ok, true)
  assert.equal(getBody.service, 'orbital-attention-telemetry')

  const optRes = await telemetryOnRequest({
    request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'OPTIONS' }),
    env: {},
  })
  assert.equal(optRes.status, 204)

  const postRes = await telemetryOnRequest({
    request: new Request('https://orbitalframeworks.dev/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'scroll_depth', path: '/', depth: 50 }),
    }),
    env: {},
  })
  assert.equal(postRes.status, 200)
  const postBody = await postRes.json()
  assert.equal(postBody.ok, true)
  assert.equal(postBody.count, 1)
})

test('4. Cloudflare Pages Function /api/lead-intake handles valid lead and defaults to orbitalframeworks.dev', async () => {
  let capturedEmailPayload = null
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (url, opts) => {
      if (url.toString().includes('/email-relay')) {
        capturedEmailPayload = JSON.parse(opts.body)
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return originalFetch(url, opts)
    }

    const res = await leadIntakeOnRequest({
      request: new Request('https://orbitalframeworks.dev/api/lead-intake', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cf-connecting-ip': '198.51.100.42',
        },
        body: JSON.stringify({
          contact: 'ops@empresa.pe',
          lane: 'b2b_ops',
          message: 'Diagnóstico de sistema de pedidos.',
          source_page: '/empresas/',
        }),
      }),
      env: { EMAIL_RELAY_URL: 'https://relay.internal.local/email-relay' },
    })

    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.ok, true)
    assert.equal(body.status, 'success')
    assert.ok(capturedEmailPayload, 'Email relay should receive payload')
    assert.equal(capturedEmailPayload.to, 'contact@orbitalframeworks.dev')
    assert.ok(capturedEmailPayload.text.includes('https://orbitalframeworks.dev/empresas/'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('5. Cloudflare Pages Middleware negotiates Markdown on / and 404, preserves HTML and infra pass-through', async () => {
  const indexMd = readFileSync(join(root, 'public/index.md'), 'utf8')
  const notFoundMd = readFileSync(join(root, 'public/404.md'), 'utf8')

  const mockAssets = {
    async fetch(req) {
      const u = new URL(req.url)
      if (u.pathname === '/index.md') {
        return new Response(indexMd, { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
      }
      if (u.pathname === '/404.md') {
        return new Response(notFoundMd, { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
      }
      return new Response('Not Found', { status: 404 })
    },
  }

  // A. Home with Accept: text/markdown -> 200 Markdown + Vary: Accept + HSTS
  const mdHomeRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/', { headers: { Accept: 'text/markdown' } }),
    env: { ASSETS: mockAssets },
    next: async () => new Response('<html>home</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
  })
  assert.equal(mdHomeRes.status, 200)
  assert.ok(mdHomeRes.headers.get('Content-Type')?.includes('text/markdown'))
  assert.ok(mdHomeRes.headers.get('Vary')?.toLowerCase().includes('accept'))
  assert.equal(mdHomeRes.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains')
  assert.ok((await mdHomeRes.text()).includes('# Orbital Frameworks'))

  // B. Home with Accept: text/html -> 200 HTML + Vary: Accept + security headers
  const htmlHomeRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/', { headers: { Accept: 'text/html' } }),
    env: { ASSETS: mockAssets },
    next: async () => new Response('<html>home</html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
  })
  assert.equal(htmlHomeRes.status, 200)
  assert.ok(htmlHomeRes.headers.get('Content-Type')?.includes('text/html'))
  assert.ok(htmlHomeRes.headers.get('Vary')?.toLowerCase().includes('accept'))
  assert.equal(htmlHomeRes.headers.get('X-Content-Type-Options'), 'nosniff')

  // C. 404 with Accept: text/markdown -> 404 Markdown + Vary: Accept
  const md404Res = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/no-existe', { headers: { Accept: 'text/markdown' } }),
    env: { ASSETS: mockAssets },
    next: async () => new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }),
  })
  assert.equal(md404Res.status, 404)
  assert.ok(md404Res.headers.get('Content-Type')?.includes('text/markdown'))
  assert.ok(md404Res.headers.get('Vary')?.toLowerCase().includes('accept'))
  assert.ok((await md404Res.text()).includes('https://orbitalframeworks.dev/llms.txt'))

  // D. Infra path /mcp/v1 passes straight through context.next() untouched
  let mcpNextCalled = false
  const mcpRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/mcp/v1', { headers: { Accept: 'text/markdown' } }),
    env: { ASSETS: mockAssets },
    next: async () => {
      mcpNextCalled = true
      return new Response('mcp-pass', { status: 200 })
    },
  })
  assert.equal(mcpNextCalled, true)
  assert.equal(await mcpRes.text(), 'mcp-pass')

  // E. /api/* routes pass to API Pages Functions and inherit security + no-store headers
  const apiRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'GET' }),
    env: { ASSETS: mockAssets },
    next: async () =>
      telemetryOnRequest({
        request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'GET' }),
        env: {},
      }),
  })
  assert.equal(apiRes.status, 200)
  assert.equal(apiRes.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains')
  assert.equal(apiRes.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(apiRes.headers.get('Cache-Control'), 'no-store')

  // F. OPTIONS /api/telemetry returns 204 with security headers and CORS
  const apiOptRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'OPTIONS' }),
    env: { ASSETS: mockAssets },
    next: async () =>
      telemetryOnRequest({
        request: new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'OPTIONS' }),
        env: {},
      }),
  })
  assert.equal(apiOptRes.status, 204)
  assert.equal(apiOptRes.headers.get('Access-Control-Allow-Origin'), '*')
  assert.equal(apiOptRes.headers.get('X-Content-Type-Options'), 'nosniff')

  // G. HEAD requests with Accept: text/markdown return headers and empty body for / and 404
  const headHomeRes = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/', {
      method: 'HEAD',
      headers: { Accept: 'text/markdown' },
    }),
    env: { ASSETS: mockAssets },
    next: async () => new Response(null, { status: 200, headers: { 'Content-Type': 'text/html' } }),
  })
  assert.equal(headHomeRes.status, 200)
  assert.ok(headHomeRes.headers.get('Content-Type')?.includes('text/markdown'))
  assert.ok(headHomeRes.headers.get('Vary')?.toLowerCase().includes('accept'))
  assert.equal(await headHomeRes.text(), '')

  const head404Res = await middlewareOnRequest({
    request: new Request('https://orbitalframeworks.dev/no-existe', {
      method: 'HEAD',
      headers: { Accept: 'text/markdown' },
    }),
    env: { ASSETS: mockAssets },
    next: async () => new Response(null, { status: 404, headers: { 'Content-Type': 'text/html' } }),
  })
  assert.equal(head404Res.status, 404)
  assert.ok(head404Res.headers.get('Content-Type')?.includes('text/markdown'))
  assert.ok(head404Res.headers.get('Vary')?.toLowerCase().includes('accept'))
  assert.equal(await head404Res.text(), '')
})

test('6. scripts/edge/wrangler.jsonc targets orbitalframeworks.dev and amplify.yml remains intact', () => {
  const wrangler = JSON.parse(readFileSync(join(root, 'scripts/edge/wrangler.jsonc'), 'utf8'))
  assert.equal(wrangler.routes[0].pattern, 'orbitalframeworks.dev/*')
  assert.equal(wrangler.routes[0].zone_name, 'orbitalframeworks.dev')
  assert.ok(existsSync(join(root, 'amplify.yml')), 'amplify.yml must remain intact until DNS cutover')
  assert.ok(existsSync(join(root, 'customHttp.yml')), 'customHttp.yml must remain intact until DNS cutover')
})

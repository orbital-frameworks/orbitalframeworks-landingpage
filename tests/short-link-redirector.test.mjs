import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { DEFAULT_ORIGIN, SHORT_LINKS, resolveShortLink } from '../functions/r/_registry.js'
import { onRequest as shortLinkOnRequest } from '../functions/r/[code].js'
import { onRequest as shortIndexOnRequest } from '../functions/r/index.js'
import { onRequest as middlewareOnRequest } from '../functions/_middleware.js'

const root = resolve(process.cwd())
const reqUrl = (p) => new URL(p, `${DEFAULT_ORIGIN}/`).toString()

test('1. Every SHORT_LINKS entry maps to an existing blog slug in src/blogData.ts', () => {
  const blogData = readFileSync(join(root, 'src/blogData.ts'), 'utf8')
  const entries = Object.entries(SHORT_LINKS)
  assert.ok(entries.length >= 18, `Expected at least 18 short links, got ${entries.length}`)
  for (const [alias, entry] of entries) {
    assert.match(alias, /^[a-z0-9-]+$/, `Invalid alias: ${alias}`)
    if (entry.pathname) {
      assert.equal(entry.pathname, '/diagnostico/')
      assert.equal(alias, 'diagnostico')
      continue
    }
    assert.ok(
      blogData.includes(`'${entry.slug}'`),
      `Alias "${alias}" points to unknown blog slug "${entry.slug}"`,
    )
    assert.ok(entry.campaign && entry.campaign.length > 3, `Missing campaign for ${alias}`)
  }
})

test('diagnostic alias redirects to the quiz, preserving safe attribution', async () => {
  const res = await shortLinkOnRequest({ request: new Request(reqUrl('/r/diagnostico?utm_content=post&evil=1')), env: {}, params: { code: 'diagnostico' } })
  assert.equal(res.status, 302)
  const loc = new URL(res.headers.get('Location'))
  assert.equal(loc.pathname, '/diagnostico/')
  assert.equal(loc.searchParams.get('utm_campaign'), 'camp_diagnostico_operativo')
  assert.equal(loc.searchParams.get('utm_content'), 'post')
  assert.equal(loc.searchParams.get('evil'), null)
})

test('2. /r/<alias> redirects 302 to canonical blog URL with full LinkedIn UTM and noindex header', async () => {
  const res = await shortLinkOnRequest({
    request: new Request(reqUrl('/r/inventario'), { method: 'GET' }),
    env: {},
    params: { code: 'inventario' },
  })
  assert.equal(res.status, 302)
  assert.equal(
    res.headers.get('Location'),
    `${DEFAULT_ORIGIN}/blog/digitalizacion-inventario-tiempos-reales-pyme/?utm_source=linkedin&utm_medium=organic_social&utm_campaign=camp_inventario_tiempo_real_pyme`,
  )
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('3. /r/<code> resolves case-insensitively, supports full slugs, and allows safe utm_content override', async () => {
  const upperRes = await shortLinkOnRequest({
    request: new Request(reqUrl('/r/Onboarding?utm_content=slide5&evil=javascript:alert(1)'), { method: 'HEAD' }),
    env: {},
    params: { code: 'Onboarding' },
  })
  assert.equal(upperRes.status, 302)
  const loc = new URL(upperRes.headers.get('Location'))
  assert.equal(loc.pathname, '/blog/onboarding-clientes-b2b-traspaso-ventas-operaciones/')
  assert.equal(loc.searchParams.get('utm_source'), 'linkedin')
  assert.equal(loc.searchParams.get('utm_campaign'), 'camp_onboarding_ventas_operaciones_b2b')
  assert.equal(loc.searchParams.get('utm_content'), 'slide5')
  assert.equal(loc.searchParams.get('evil'), null)

  const bySlug = resolveShortLink('control-compras-internas-aprobaciones-b2b-trazables')
  assert.equal(bySlug?.alias, 'compras')
})

test('4. Unknown /r/<code> returns 404 noindex, POST returns 405, and /r/ redirects to /blog/', async () => {
  const notFound = await shortLinkOnRequest({
    request: new Request(reqUrl('/r/no-existe'), { method: 'GET' }),
    env: {},
    params: { code: 'no-existe' },
  })
  assert.equal(notFound.status, 404)
  assert.equal(notFound.headers.get('X-Robots-Tag'), 'noindex, nofollow')

  const badMethod = await shortLinkOnRequest({
    request: new Request(reqUrl('/r/inventario'), { method: 'POST' }),
    env: {},
    params: { code: 'inventario' },
  })
  assert.equal(badMethod.status, 405)

  const indexRes = await shortIndexOnRequest({
    request: new Request(reqUrl('/r/'), { method: 'GET' }),
    env: {},
  })
  assert.equal(indexRes.status, 302)
  assert.equal(indexRes.headers.get('Location'), `${DEFAULT_ORIGIN}/blog/`)
})

test('5. _middleware.js preserves 302 Location and security headers for /r/<code>', async () => {
  const req = new Request(reqUrl('/r/compras'), { method: 'GET' })
  const res = await middlewareOnRequest({
    request: req,
    env: {},
    next: () => shortLinkOnRequest({ request: req, env: {}, params: { code: 'compras' } }),
  })
  assert.equal(res.status, 302)
  assert.equal(
    res.headers.get('Location'),
    `${DEFAULT_ORIGIN}/blog/control-compras-internas-aprobaciones-b2b-trazables/?utm_source=linkedin&utm_medium=organic_social&utm_campaign=camp_control_compras_aprobaciones_b2b`,
  )
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

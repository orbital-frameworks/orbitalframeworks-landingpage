import assert from 'node:assert/strict'
import { accessSync, constants, existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import test from 'node:test'

const root = resolve(process.cwd())
function resolveDistDir() {
  if (process.env.DIST_DIR) return resolve(root, process.env.DIST_DIR)
  const defaultDist = join(root, 'dist')
  if (existsSync('/tmp/orbital-dist')) {
    try {
      accessSync(defaultDist, constants.W_OK)
    } catch {
      return '/tmp/orbital-dist'
    }
  }
  return defaultDist
}
const dist = resolveDistDir()
const html = (path) => readFileSync(join(dist, path), 'utf8')

test('blog cards have a single keyboard-accessible link wrapping the full card', () => {
  const page = html('blog/index.html')
  assert.match(page, /<article class="blogPostCard"><a href="\/blog\/software-a-medida-o-saas-como-decidir\/" class="blogPostCardSurface"/)
  assert.match(page, /class="blogPostCardReadLink">Leer análisis/)
  assert.doesNotMatch(page, /<h3 class="blogPostCardTitle"><a /)
  assert.match(page, /href="#articulos"[^>]*>Leer artículos/)
  assert.match(page, /<a class="blogRssLink" href="\/feed\.xml">Abrir feed RSS<\/a>/)
  assert.doesNotMatch(page, /Copiar enlace RSS/)
  assert.doesNotMatch(page, /Suscribirse vía RSS/)
})

test('four services are fully clickable and the internal systems card has a contact destination', () => {
  const page = html('index.html')
  const anchors = [...page.matchAll(/<a class="serviceCard" data-variant="([1-4])" href="([^"]+)"/g)]
  assert.deepEqual(anchors.map((a) => [a[1], a[2]]), [
    ['1', '/servicios/landing-pages-b2b/'],
    ['2', '/servicios/desarrollo-software-medida/'],
    ['3', '/servicios/automatizacion-procesos/'],
    ['4', '#contacto'],
  ])
  assert.match(page, /Consultar por sistemas internos/)
})

test('service and article primary CTAs open Gmail with the existing contact address', () => {
  for (const path of [
    'blog/software-a-medida-o-saas-como-decidir/index.html',
    'servicios/desarrollo-software-medida/index.html',
    'servicios/automatizacion-procesos/index.html',
    'servicios/landing-pages-b2b/index.html',
  ]) {
    const page = html(path)
    assert.match(page, /href="https:\/\/mail\.google\.com\/mail\/\?view=cm&amp;fs=1&amp;to=contact%40orbitalframeworks\.dev/)
    assert.match(page, /Consultar por correo/)
    assert.doesNotMatch(page, /Consultar por correo oficial|Consultar por Gmail|Abrir borrador en Gmail/)
  }
})

test('blog articles include a discrete LinkedIn company page follow CTA', () => {
  const page = html('blog/software-a-medida-o-saas-como-decidir/index.html')
  assert.match(page, /class="blogFollowLinkedIn"/)
  assert.match(page, /href="https:\/\/www\.linkedin\.com\/company\/orbitalframeworks\/"/)
})

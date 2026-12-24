import { readFile } from 'node:fs/promises'

const origin = process.env.ORBITAL_PUBLIC_URL ?? 'https://orbitalframeworks.dev'

async function fetchText(path) {
  const response = await fetch(new URL(path, origin), {
    redirect: 'follow',
    headers: { 'user-agent': 'OrbitalFrameworks-Deployment-Verification/1.0' },
  })

  if (!response.ok) {
    throw new Error(`${path} returned HTTP ${response.status}`)
  }

  return { response, text: await response.text() }
}

const checks = []
function check(label, condition, detail = '') {
  checks.push({ label, passed: Boolean(condition), detail })
}

const { response: pageResponse, text: html } = await fetchText('/')
const { response: privacyResponse, text: privacy } = await fetchText('/privacy')
const { response: termsResponse, text: terms } = await fetchText('/terms')
const { response: oauthAppResponse, text: oauthApp } = await fetchText('/orbital-leads-gmail')
const { text: about } = await fetchText('/sobre-orbital-frameworks/')
const { text: checkioCase } = await fetchText('/casos/checkio/')
const { text: wasyCase } = await fetchText('/casos/wasy/')
const { text: localisaCase } = await fetchText('/casos/localisa/')
const { text: perulogCase } = await fetchText('/casos/perulog-pallets/')
const retiredVetErpResponse = await fetch(new URL('/casos/veterp/', origin), { redirect: 'manual' })
const { text: sitemap } = await fetchText('/sitemap.xml')
const responsiveArt = await Promise.all(['/portfolio/astro-480.webp', '/portfolio/astro-720.webp'].map(async (path) => {
  const response = await fetch(new URL(path, origin), { redirect: 'follow' })
  const bytes = new Uint8Array(await response.arrayBuffer())
  const signature = Buffer.from(bytes.slice(0, 12)).toString('latin1')
  return { path, status: response.status, mime: response.headers.get('content-type') ?? '', size: bytes.length, isWebP: signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP' }
}))
const expectedSitemap = await readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8')
const structuredDataMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
const structuredData = structuredDataMatch ? JSON.parse(structuredDataMatch[1]) : null
const structuredTypes = structuredData?.['@graph']?.map((item) => item['@type']) ?? []

check('Expected production title', html.includes('<title>Software a medida y automatización para empresas | Orbital Frameworks</title>'))
check('Prerendered commercial heading', html.includes('class="heroTitle"') && ['SOFTWARE', 'PARA TU'].every((word) => html.includes(`>${word}<`)) && html.includes('>EMPRESA'))
check('Checkio public link', checkioCase.includes('https://checkio-frontend.onrender.com/landing'))
check('Wasy public link', wasyCase.includes('https://wasy.store/'))
check('Localisa public link', localisaCase.includes('https://www.localisa.pe/'))
check('PeruLog public link', perulogCase.includes('https://perulogpallets.com.pe/'))
check('Case product CTAs are prominent in markup', [checkioCase, wasyCase, localisaCase, perulogCase].every((page) => page.includes('Abrir producto público')))
check('Retired VetERP route returns 404', retiredVetErpResponse.status === 404, `HTTP ${retiredVetErpResponse.status}`)
check('Original project visual assets preserved', html.includes('/assets/checkio-') && html.includes('/assets/PerulogPallets-'))
check('Responsive portfolio WebP referenced', html.includes('/portfolio/astro-480.webp') && html.includes('/portfolio/astro-720.webp') && !html.includes('/assets/Astro%20showing-'))
check('Responsive portfolio WebP live and valid', responsiveArt.every((asset) => asset.status === 200 && asset.mime.startsWith('image/webp') && asset.isWebP && asset.size > 1000), responsiveArt.map((asset) => `${asset.path}: HTTP ${asset.status} ${asset.mime} ${asset.size} B`).join(', '))
check('Original visual architecture', html.includes('class="servicesManifesto"') && html.includes('class="portfolioRobot"') && html.includes('class="heroShapes"'))
check('Structured data graph', structuredTypes.includes('Organization') && structuredTypes.includes('WebSite') && structuredTypes.includes('WebPage') && structuredTypes.includes('ItemList') && structuredTypes.includes('Service') && structuredTypes.includes('Person'), structuredTypes.join(', '))
check('Identity metadata is explicit', html.includes('<meta name="application-name" content="Orbital Frameworks"') && html.includes('Orbital Frameworks Perú') && html.includes('"name": "Angel Reaño"') && html.includes('"name": "Mathias Javier Murillo"'))
check('Home describes Orbital Leads and links legal pages', html.includes('Orbital Leads') && html.includes('href="/privacy"') && html.includes('href="/terms"'))
check('Privacy URL returns 200 and distinct policy', privacyResponse.status === 200 && privacy.includes('Política de privacidad') && privacy.includes('Google API Services User Data Policy') && privacy.includes('Limited Use') && !privacy.includes('class="heroTitle"'), `${privacyResponse.status} ${privacyResponse.url}`)
check('Privacy keeps exact public URL', privacyResponse.url === new URL('/privacy', origin).href, privacyResponse.url)
check('Terms URL returns 200 and distinct terms', termsResponse.status === 200 && terms.includes('Términos de uso') && terms.includes('Orbital Leads') && !terms.includes('class="heroTitle"'), `${termsResponse.status} ${termsResponse.url}`)
check('Terms keeps exact public URL', termsResponse.url === new URL('/terms', origin).href, termsResponse.url)
check('Privacy and Terms content differ', privacy !== terms)
check('OAuth app homepage is published', oauthAppResponse.status === 200 && oauthApp.includes('<h1>Orbital Leads Gmail</h1>') && oauthApp.includes('Aplicación OAuth interna / Orbital Frameworks'), `${oauthAppResponse.status} ${oauthAppResponse.url}`)
check('OAuth app homepage stays out of search indexing', oauthApp.includes('<meta name="robots" content="noindex, follow" />'))
check('About page is published and structured', about.includes('Qué es Orbital Frameworks.') && about.includes('Orbital Frameworks es una empresa peruana de desarrollo de software y soluciones digitales.') && about.includes('"@type": "AboutPage"'))
check('Structured logo uses published asset', html.includes('https://orbitalframeworks.dev/favicon-192.png') && !html.includes('Logo_favicon.png'))
check('Published sitemap matches repository', sitemap.trim() === expectedSitemap.trim())
check('HTTPS final URL', pageResponse.url.startsWith('https://'), pageResponse.url)

// A matching XML file alone does not prove its destinations are indexable.
// Check the actual canonical URLs without following redirects. Keep failures
// isolated so one bad URL does not prevent diagnosis of the remaining pages.
const sitemapUrls = Array.from(sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g), match => match[1].trim())
check('Sitemap contains unique URLs', sitemapUrls.length > 0 && new Set(sitemapUrls).size === sitemapUrls.length, `${sitemapUrls.length} URLs`)
for (let i = 0; i < sitemapUrls.length; i += 5) {
  const results = await Promise.all(sitemapUrls.slice(i, i + 5).map(async (url) => {
    try {
      const canonical = new URL(url)
      if (canonical.origin !== 'https://orbitalframeworks.dev' || canonical.search || canonical.hash) {
        return { url, passed: false, detail: 'Non-canonical sitemap URL' }
      }
      const response = await fetch(new URL(canonical.pathname, origin), {
        redirect: 'manual',
        headers: { 'user-agent': 'OrbitalFrameworks-Deployment-Verification/1.0' },
        signal: AbortSignal.timeout(12000),
      })
      const body = await response.text()
      const canonicals = Array.from(body.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/gi), match => match[1])
      const noindex = /<meta\s+name="(?:robots|googlebot)"\s+content="[^"]*\bnoindex\b/i.test(body) ||
        /\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? '')
      const passed = response.status === 200 && (response.headers.get('content-type') ?? '').includes('text/html') &&
        canonicals.length === 1 && canonicals[0] === url && !noindex
      return { url, passed, detail: `HTTP ${response.status}; canonical=${canonicals.join(', ') || '(missing)'}; noindex=${noindex}` }
    } catch (error) {
      return { url, passed: false, detail: `UNREACHABLE: ${error.message}` }
    }
  }))
  for (const result of results) check(`Sitemap destination ${result.url}`, result.passed, result.detail)
}

const cacheControl = pageResponse.headers.get('cache-control') ?? '(missing)'
const age = pageResponse.headers.get('age') ?? '(missing)'
const hsts = pageResponse.headers.get('strict-transport-security') ?? '(missing)'
const contentTypeOptions = pageResponse.headers.get('x-content-type-options') ?? '(missing)'
const frameOptions = pageResponse.headers.get('x-frame-options') ?? '(missing)'
const referrerPolicy = pageResponse.headers.get('referrer-policy') ?? '(missing)'
const permissionsPolicy = pageResponse.headers.get('permissions-policy') ?? '(missing)'

check('HTML cache requires revalidation', cacheControl.includes('max-age=0') && cacheControl.includes('must-revalidate'), cacheControl)
check('HSTS enabled', hsts.includes('max-age=31536000'), hsts)
check('MIME sniffing disabled', contentTypeOptions.toLowerCase() === 'nosniff', contentTypeOptions)
check('Framing restricted', frameOptions.toUpperCase() === 'SAMEORIGIN', frameOptions)
check('Referrer policy configured', referrerPolicy === 'strict-origin-when-cross-origin', referrerPolicy)
check('Sensitive browser capabilities disabled', permissionsPolicy.includes('camera=()') && permissionsPolicy.includes('microphone=()') && permissionsPolicy.includes('geolocation=()'), permissionsPolicy)

console.log(`URL: ${pageResponse.url}`)
console.log(`Cache-Control: ${cacheControl}`)
console.log(`Age: ${age}`)

for (const result of checks) {
  console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.label}${result.detail ? ` — ${result.detail}` : ''}`)
}

const failures = checks.filter((result) => !result.passed)
if (failures.length > 0) {
  throw new Error(`Production verification failed: ${failures.length} check(s) did not pass`)
}

console.log('Production verification passed')

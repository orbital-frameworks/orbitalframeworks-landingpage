#!/usr/bin/env node
/**
 * Centralized CLI renderer for Orbital Frameworks LinkedIn visual assets.
 * Supports:
 *   --mode carousel  -> slide-01..NN.png (1080x1350), feed-slide-01..NN.png (432x540), carousel PDF (<450 KB)
 *   --mode single    -> post-single-v1.png (1080x1350), feed-single-v1.png (432x540)
 *
 * Uses shared assets in docs/social/_shared/ (no per-folder asset duplication),
 * sandbox-safe Chrome dirs under /tmp/orbital-chrome-render, strict DOM/typography/
 * Orbi/collision/PDF-weight validation, and outputs render-manifest.json with SHA-256.
 */
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const REPO_ROOT = resolve(__dirname, '..')
const DEFAULT_MAX_PDF_BYTES = 450 * 1024 // 460,800 bytes

function parseArgs(argv) {
  const opts = {
    dir: null,
    mode: null,
    source: 'source.html',
    pdfName: 'carousel-v1.pdf',
    singleName: 'post-single-v1.png',
    feedSingleName: 'feed-single-v1.png',
    maxPdfBytes: DEFAULT_MAX_PDF_BYTES,
    maxOrbiSlides: 2,
    minBodyPx: 24,
    minBadgePx: 16,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = argv[i + 1]
    if (arg === '--dir' && next) { opts.dir = next; i++ }
    else if (arg === '--mode' && next) { opts.mode = next; i++ }
    else if (arg === '--source' && next) { opts.source = next; i++ }
    else if (arg === '--pdf-name' && next) { opts.pdfName = next; i++ }
    else if (arg === '--single-name' && next) { opts.singleName = next; i++ }
    else if (arg === '--feed-single-name' && next) { opts.feedSingleName = next; i++ }
    else if (arg === '--max-pdf-bytes' && next) { opts.maxPdfBytes = Number(next); i++ }
    else if (arg === '--max-orbi-slides' && next) { opts.maxOrbiSlides = Number(next); i++ }
    else if (arg === '--min-body-px' && next) { opts.minBodyPx = Number(next); i++ }
    else if (arg === '--min-badge-px' && next) { opts.minBadgePx = Number(next); i++ }
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/render-social-asset.mjs --dir <relOrAbsDir> --mode <carousel|single> [--source source.html] [--pdf-name carousel-v1.pdf] [--single-name post-single-v1.png] [--max-pdf-bytes 460800]')
      process.exit(0)
    }
  }
  if (!opts.dir) {
    throw new Error('MISSING_ARG: --dir is required')
  }
  if (!opts.mode || !['carousel', 'single'].includes(opts.mode)) {
    throw new Error('INVALID_ARG: --mode must be "carousel" or "single"')
  }
  return opts
}

function loadPlaywright() {
  const candidates = [
    '/srv/orbital/runtimes/private/social-release/package.json',
    '/srv/orbital/workspaces/Content-Factory/package.json',
    join(REPO_ROOT, 'package.json'),
  ]
  for (const pkgPath of candidates) {
    if (!existsSync(pkgPath)) continue
    try {
      const req = createRequire(pkgPath)
      const pw = req('playwright')
      if (pw?.chromium) return pw
    } catch {
      // try next candidate
    }
  }
  throw new Error('PLAYWRIGHT_NOT_FOUND in known runtime locations')
}

async function sha256File(filePath) {
  return createHash('sha256').update(await readFile(filePath)).digest('hex')
}

export function inspectPdfBuffer(buf) {
  const latin = buf.toString('latin1')
  const imageXObjects = (latin.match(/\/Subtype\s*\/Image\b/g) || []).length
  const embeddedFonts = (latin.match(/\/Type\s*\/Font\b/g) || []).length
  const flateStreams = (latin.match(/\/FlateDecode\b/g) || []).length
  const pages = (latin.match(/\/Type\s*\/Page\b(?!s)/g) || []).length
  return {
    bytes: buf.length,
    kb: Number((buf.length / 1024).toFixed(1)),
    pages,
    imageXObjects,
    embeddedFonts,
    flateStreams,
  }
}

async function renderFeedPreview(browser, sourcePngPath, outPath, bgHex = '#F7F8FA') {
  const pngB64 = (await readFile(sourcePngPath)).toString('base64')
  const feedHtml = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:${bgHex};width:432px;height:540px;overflow:hidden}
img{width:432px;height:540px;object-fit:cover;display:block}
</style></head><body><img src="data:image/png;base64,${pngB64}" alt="Feed Preview"></body></html>`
  const pFeed = await browser.newPage({ viewport: { width: 432, height: 540 }, deviceScaleFactor: 1 })
  try {
    await pFeed.setContent(feedHtml, { waitUntil: 'load' })
    await pFeed.screenshot({ path: outPath })
  } finally {
    await pFeed.close()
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const targetDir = resolve(process.cwd(), opts.dir)
  const sourcePath = join(targetDir, opts.source)
  if (!existsSync(sourcePath)) {
    throw new Error(`SOURCE_HTML_NOT_FOUND: ${sourcePath}`)
  }

  const { chromium } = loadPlaywright()

  // Sandbox-safe writable Chrome runtime dirs under /tmp so crashpad never fails inside read-only bwrap
  const chromeTmp = '/tmp/orbital-chrome-render'
  await mkdir(join(chromeTmp, 'home'), { recursive: true })
  await mkdir(join(chromeTmp, 'config'), { recursive: true })
  await mkdir(join(chromeTmp, 'cache'), { recursive: true })

  const executablePath = existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    env: {
      ...process.env,
      HOME: join(chromeTmp, 'home'),
      XDG_CONFIG_HOME: join(chromeTmp, 'config'),
      XDG_CACHE_HOME: join(chromeTmp, 'cache'),
    },
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-crash-reporter', '--no-first-run'],
  })

  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1350 },
      deviceScaleFactor: 1,
    })
    await page.goto('file://' + sourcePath, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)

    // Pre-read Orbi PNGs as data URIs for alpha inspection (avoids file:// canvas tainting)
    const orbiRefs = await page.evaluate(() => {
      return [...document.querySelectorAll('.page')].flatMap((node, idx) => {
        const slide = Number(node.getAttribute('data-slide') || idx + 1)
        return [...node.querySelectorAll('img')]
          .filter((img) => /orbi-/i.test(img.getAttribute('src') || '') || img.classList.contains('orbi-img') || img.hasAttribute('data-orbi'))
          .map((img) => ({ slide, src: img.getAttribute('src') || '' }))
      })
    })
    const orbiDataMap = {}
    for (const ref of orbiRefs) {
      if (!ref.src || orbiDataMap[ref.src]) continue
      const absImg = resolve(targetDir, ref.src)
      if (existsSync(absImg)) {
        orbiDataMap[ref.src] = 'data:image/png;base64,' + (await readFile(absImg)).toString('base64')
      }
    }

    // 1. Collect DOM, typography, image, overflow, and Orbi metrics
    const qa = await page.evaluate(async ({ mode, minBodyPx, minBadgePx, orbiDataMap }) => {
      const toRect = (el) => {
        const r = el.getBoundingClientRect()
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        }
      }
      const intersect = (a, b, pad = 2) =>
        !(a.right - pad <= b.left || a.left + pad >= b.right || a.bottom - pad <= b.top || a.top + pad >= b.bottom)

      const loadedFonts = [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`)

      const pages = [...document.querySelectorAll('.page')]
      const slideReports = []
      const allOrbiChecks = []
      let globalMinBodyPx = Infinity
      let globalMinBadgePx = Infinity
      const tinyTextViolations = []

      for (let idx = 0; idx < pages.length; idx++) {
        const node = pages[idx]
        const slideNum = Number(node.getAttribute('data-slide') || idx + 1)
        const pr = toRect(node)

        const images = [...node.querySelectorAll('img')].map((img) => ({
          src: img.getAttribute('src') || '',
          className: img.className || '',
          loaded: img.complete && img.naturalWidth > 0,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          isOrbi: /orbi-/i.test(img.getAttribute('src') || '') || img.classList.contains('orbi-img') || img.hasAttribute('data-orbi'),
        }))

        const overflows = []
        const descendants = [...node.querySelectorAll('*')]
        for (const el of descendants) {
          const style = getComputedStyle(el)
          if (style.display === 'none' || style.visibility === 'hidden') continue
          const r = toRect(el)
          if (r.width === 0 || r.height === 0) continue

          const clipped = style.overflow === 'hidden' || style.overflowY === 'hidden' || style.overflowX === 'hidden'
          if (clipped && (el.scrollHeight > el.clientHeight + 4 || el.scrollWidth > el.clientWidth + 4)) {
            overflows.push({
              type: 'scroll_overflow',
              tag: el.tagName,
              className: String(el.className || '').slice(0, 60),
              text: (el.innerText || '').trim().slice(0, 50),
              scrollH: el.scrollHeight,
              clientH: el.clientHeight,
              scrollW: el.scrollWidth,
              clientW: el.clientWidth,
            })
          }

          if (r.right > pr.right + 2 || r.bottom > pr.bottom + 2 || r.left < pr.left - 2 || r.top < pr.top - 2) {
            overflows.push({
              type: 'out_of_canvas',
              tag: el.tagName,
              className: String(el.className || '').slice(0, 60),
              text: (el.innerText || '').trim().slice(0, 50),
              rect: { l: Math.round(r.left - pr.left), t: Math.round(r.top - pr.top), r: Math.round(r.right - pr.left), b: Math.round(r.bottom - pr.top) },
            })
          }
        }

        let slideMinBody = Infinity
        let slideMinBadge = Infinity
        for (const el of descendants) {
          const style = getComputedStyle(el)
          if (style.display === 'none' || style.visibility === 'hidden') continue
          const directText = [...el.childNodes]
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent.trim())
            .join('')
          if (!directText) continue

          const fontSize = parseFloat(style.fontSize)
          const role = el.getAttribute('data-role') || el.closest('[data-role]')?.getAttribute('data-role') || ''
          const cls = String(el.className || '') + ' ' + String(el.parentElement?.className || '')
          const isBadgeOrMeta =
            role === 'badge' ||
            role === 'meta' ||
            /(badge|meta|kicker|tag|pill|footer|header|eyebrow|label|index|num|step-tag|code|caption-meta)/i.test(cls)

          if (isBadgeOrMeta) {
            if (fontSize < slideMinBadge) slideMinBadge = fontSize
            if (fontSize < globalMinBadgePx) globalMinBadgePx = fontSize
            if (fontSize < minBadgePx) {
              tinyTextViolations.push({
                slide: slideNum,
                kind: 'badge_below_floor',
                fontSize,
                floor: minBadgePx,
                className: String(el.className || '').slice(0, 60),
                text: directText.slice(0, 50),
              })
            }
          } else {
            if (fontSize < slideMinBody) slideMinBody = fontSize
            if (fontSize < globalMinBodyPx) globalMinBodyPx = fontSize
            if (fontSize < minBodyPx) {
              tinyTextViolations.push({
                slide: slideNum,
                kind: 'body_below_floor',
                fontSize,
                floor: minBodyPx,
                className: String(el.className || '').slice(0, 60),
                text: directText.slice(0, 50),
              })
            }
          }
        }

        const orbiEls = [...node.querySelectorAll('img')].filter(
          (img) => /orbi-/i.test(img.getAttribute('src') || '') || img.classList.contains('orbi-img') || img.hasAttribute('data-orbi'),
        )
        for (const img of orbiEls) {
          const srcAttr = img.getAttribute('src') || ''
          const box = toRect(img)
          let alphaAtCorner = null
          let transparentRatio = null
          let visBox = box
          const dataUri = orbiDataMap[srcAttr]
          if (dataUri) {
            const im = new Image()
            im.src = dataUri
            await im.decode()
            const c = document.createElement('canvas')
            c.width = im.naturalWidth
            c.height = im.naturalHeight
            const ctx = c.getContext('2d')
            ctx.drawImage(im, 0, 0)
            const data = ctx.getImageData(0, 0, c.width, c.height).data
            alphaAtCorner = data[3]
            let transparent = 0
            let minX = c.width, minY = c.height, maxX = 0, maxY = 0
            for (let y = 0; y < c.height; y++) {
              for (let x = 0; x < c.width; x++) {
                const a = data[(y * c.width + x) * 4 + 3]
                if (a === 0) transparent++
                else {
                  if (x < minX) minX = x
                  if (x > maxX) maxX = x
                  if (y < minY) minY = y
                  if (y > maxY) maxY = y
                }
              }
            }
            transparentRatio = Number((transparent / (c.width * c.height)).toFixed(4))
            visBox = {
              left: box.left + box.width * (minX / c.width),
              top: box.top + box.height * (minY / c.height),
              right: box.left + box.width * ((maxX + 1) / c.width),
              bottom: box.top + box.height * ((maxY + 1) / c.height),
            }
          }

          const collisions = []
          for (const other of descendants) {
            if (other === img || other.contains(img) || img.contains(other)) continue
            const directText = [...other.childNodes]
              .filter((n) => n.nodeType === Node.TEXT_NODE)
              .map((n) => n.textContent.trim())
              .join('')
            if (!directText) continue
            const or = toRect(other)
            if (or.width === 0 || or.height === 0) continue
            if (intersect(visBox, or, 3)) {
              collisions.push({
                tag: other.tagName,
                className: String(other.className || '').slice(0, 50),
                text: directText.slice(0, 40),
              })
            }
          }

          allOrbiChecks.push({
            slide: slideNum,
            src: srcAttr,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            alphaAtCorner,
            transparentRatio,
            collisions,
          })
        }

        slideReports.push({
          slide: slideNum,
          width: Math.round(pr.width),
          height: Math.round(pr.height),
          textLength: node.innerText.trim().length,
          imagesCount: images.length,
          imagesOk: images.every((im) => im.loaded),
          hasOrbi: orbiEls.length > 0,
          minBodyFontPx: Number.isFinite(slideMinBody) ? slideMinBody : null,
          minBadgeFontPx: Number.isFinite(slideMinBadge) ? slideMinBadge : null,
          overflows,
        })
      }

      const orbiSlidesCount = slideReports.filter((s) => s.hasOrbi).length
      return {
        mode,
        pageCount: pages.length,
        loadedFonts: [...new Set(loadedFonts)],
        slides: slideReports,
        typography: {
          minBodyFontPx: Number.isFinite(globalMinBodyPx) ? globalMinBodyPx : null,
          minBadgeFontPx: Number.isFinite(globalMinBadgePx) ? globalMinBadgePx : null,
          violations: tinyTextViolations,
        },
        orbi: {
          slidesWithOrbi: orbiSlidesCount,
          checks: allOrbiChecks,
        },
      }
    }, { mode: opts.mode, minBodyPx: opts.minBodyPx, minBadgePx: opts.minBadgePx, orbiDataMap })

    // 2. Enforce strict QA gates
    const errors = []
    if (opts.mode === 'single' && qa.pageCount !== 1) {
      errors.push(`EXPECTED_1_PAGE_FOR_SINGLE_MODE got ${qa.pageCount}`)
    }
    if (opts.mode === 'carousel' && qa.pageCount < 2) {
      errors.push(`EXPECTED_MULTI_PAGE_FOR_CAROUSEL_MODE got ${qa.pageCount}`)
    }
    for (const s of qa.slides) {
      if (s.width !== 1080 || s.height !== 1350) {
        errors.push(`SLIDE_${s.slide}_BAD_DIMENSIONS:${s.width}x${s.height}`)
      }
      if (!s.imagesOk) {
        errors.push(`SLIDE_${s.slide}_BROKEN_IMAGE`)
      }
      if (s.overflows.length > 0) {
        errors.push(`SLIDE_${s.slide}_OVERFLOWS:${JSON.stringify(s.overflows.slice(0, 3))}`)
      }
    }
    if (qa.loadedFonts.length === 0) {
      errors.push('NO_WEB_FONTS_LOADED')
    }
    if (qa.typography.violations.length > 0) {
      errors.push(`TYPOGRAPHY_FLOOR_VIOLATIONS:${JSON.stringify(qa.typography.violations.slice(0, 5))}`)
    }
    if (qa.orbi.slidesWithOrbi > opts.maxOrbiSlides) {
      errors.push(`ORBI_SLIDE_LIMIT_EXCEEDED:${qa.orbi.slidesWithOrbi}>${opts.maxOrbiSlides}`)
    }
    for (const oc of qa.orbi.checks) {
      if (oc.alphaAtCorner === null || oc.alphaAtCorner !== 0 || oc.transparentRatio < 0.2) {
        errors.push(`ORBI_ALPHA_INVALID_SLIDE_${oc.slide}:corner=${oc.alphaAtCorner},ratio=${oc.transparentRatio}`)
      }
      if (oc.collisions.length > 0) {
        errors.push(`ORBI_COLLISION_SLIDE_${oc.slide}:${JSON.stringify(oc.collisions.slice(0, 3))}`)
      }
    }

    if (errors.length > 0) {
      throw new Error(`DOM_QA_FAILED:\n- ${errors.join('\n- ')}`)
    }

    // 3. Render outputs
    const outputs = []
    let pdfStats = null

    if (opts.mode === 'single') {
      const singlePath = join(targetDir, opts.singleName)
      const feedPath = join(targetDir, opts.feedSingleName)
      await page.locator('.page').first().screenshot({ path: singlePath })
      outputs.push(opts.singleName)
      await renderFeedPreview(browser, singlePath, feedPath)
      outputs.push(opts.feedSingleName)
    } else {
      for (let i = 0; i < qa.pageCount; i++) {
        const idxStr = String(i + 1).padStart(2, '0')
        const slideFile = `slide-${idxStr}.png`
        const feedFile = `feed-slide-${idxStr}.png`
        const slidePath = join(targetDir, slideFile)
        const feedPath = join(targetDir, feedFile)
        await page.locator('.page').nth(i).screenshot({ path: slidePath })
        outputs.push(slideFile)
        await renderFeedPreview(browser, slidePath, feedPath)
        outputs.push(feedFile)
      }

      const pdfPath = join(targetDir, opts.pdfName)
      await page.pdf({
        path: pdfPath,
        printBackground: true,
        preferCSSPageSize: true,
        width: '1080px',
        height: '1350px',
      })
      const pdfBuf = await readFile(pdfPath)
      pdfStats = inspectPdfBuffer(pdfBuf)
      if (pdfStats.bytes > opts.maxPdfBytes) {
        throw new Error(`PDF_TOO_HEAVY: ${pdfStats.bytes} bytes (${pdfStats.kb} KB) exceeds limit ${opts.maxPdfBytes} bytes`)
      }
      outputs.push(opts.pdfName)
    }

    // 4. Compute SHA-256 checksums for all outputs
    const checksums = []
    for (const file of outputs) {
      const full = join(targetDir, file)
      checksums.push({
        file,
        sha256: await sha256File(full),
        bytes: (await stat(full)).size,
      })
    }

    const manifest = {
      schema: 'orbital.social-render-manifest.v2',
      createdAt: new Date().toISOString(),
      mode: opts.mode,
      status: 'QA_VERIFIED_READY',
      canvas: { width: 1080, height: 1350, count: qa.pageCount },
      source: relative(REPO_ROOT, sourcePath),
      renderer: 'scripts/render-social-asset.mjs',
      typography: qa.typography,
      loadedFonts: qa.loadedFonts,
      orbi: qa.orbi,
      layout: qa.slides,
      pdfStats,
      outputs: checksums,
    }
    const manifestPath = join(targetDir, 'render-manifest.json')
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

    console.log(JSON.stringify({
      status: 'RENDER_PASS',
      mode: opts.mode,
      dir: targetDir,
      pages: qa.pageCount,
      typography: {
        minBodyFontPx: qa.typography.minBodyFontPx,
        minBadgeFontPx: qa.typography.minBadgeFontPx,
      },
      orbiSlides: qa.orbi.slidesWithOrbi,
      pdfStats,
      outputs: checksums.map((c) => ({ file: c.file, kb: Number((c.bytes / 1024).toFixed(1)), sha256: c.sha256.slice(0, 12) })),
    }, null, 2))
  } finally {
    await browser.close()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('[render-social-asset] ERROR:', err.message)
    process.exit(1)
  })
}

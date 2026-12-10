# Cloudflare Pages Migration Audit & Readiness Report — 2026-12-09

- **Repository:** `/srv/orbital/workspaces/orbitalframeworks-landingpage`
- **Target Hosting:** Cloudflare Pages (with native Pages Functions)
- **Target Canonical Domain:** `https://orbitalframeworks.dev/`
- **Legacy Hosting (preserved until cutover):** AWS Amplify Hosting (`orbitalframeworks.qzz.io`)
- **Separate Infrastructure (strictly untouched):** `https://devspace.orbitalframeworks.qzz.io/mcp` (VPS DevSpace)
- **Execution Mode:** Local readiness & verification only (no deploy, no DNS mutation, no `git commit`/`push`, no GitHub Actions triggers)

---

## 1. Audit Scope & Preserved Concurrent Work

### Included Tracked Production Surfaces
- Root config & HTML: `amplify.yml`, `customHttp.yml`, `package.json`, `index.html`, `vite.config.ts`
- Public assets & SEO: `public/` (`robots.txt`, `sitemap.xml`, `llms.txt`, `index.md`, `404.md`, `feed.xml`, `consultas/index.html`, `pedidos/index.html`, `google466769daa2952733.html`, plus new `_headers` and `_routes.json`)
- Application & data: `src/` (`blogData.ts`, `blogB2B05Html.ts`, `servicesData.ts`, `analytics.ts`, `ContactCapturePanel.tsx`, `OAuthAppPage.tsx`)
- Edge & build scripts: `functions/` (new), `scripts/` (`build.mjs`, `optimize-images.mjs`, `prerender.mjs`, `verify-build.mjs`, `verify-production.mjs`, `verify-agent-production.mjs`, `serve-negotiation.mjs`, `process-inbound-lead.mjs`, `scripts/edge/*`)
- Tracked tests: `tests/*.test.mjs`

### Explicitly Excluded / Preserved Untouched
- Pre-existing concurrent working-tree edits (10 files in `docs/` and `scripts/`):
  - `docs/BLOG_TO_LINKEDIN_OPERATING_SYSTEM.md`
  - `docs/LINKEDIN_COMPANY_PUBLISHER.md`
  - `docs/blog-linkedin-manifest.json`
  - `docs/linkedin-automatizacion-procesos-vs-excel-riesgo-operativo-handoff.md`
  - `docs/linkedin-pilot-handoff-2026-10-17.md`
  - `docs/social/CAROUSEL_PRODUCTION_METHOD.md`
  - `scripts/blog-linkedin-gate.mjs`
  - `scripts/linkedin-company-publisher.mjs`
  - `scripts/social-release-core.mjs`
  - `scripts/social-release-publisher.mjs`
- Untracked directories/files: `docs/social/*`, `docs/cro/*`, `tests/isolated-*`, `graphify-out/`, `tests/editorial-bundles-validation.test.mjs`, `tests/linkedin-pending-recovery.test.mjs`.

---

## 2. AWS Amplify Artifacts & Zero-Downtime Preservation

| File | Current Role on AWS Amplify | Migration Action |
|---|---|---|
| `amplify.yml` | Installs ImageMagick (`dnf`/`yum`), runs `npm ci`, `npm run lint`, `npm run build`, `npm test`, publishes `dist/`. | **Kept intact** so AWS Amplify stays functional until DNS cutover and `tests/agent-readiness.test.mjs` remains green. |
| `customHttp.yml` | Declares security headers, HTML/MD `Cache-Control` + `Vary: Accept`, `/assets/**` immutable cache, `/portfolio/**` cache, `/sitemap.xml`, `/robots.txt`, `/llms.txt`. | **Kept intact** until cutover; full parity replicated in `public/_headers` (emitted to `dist/_headers`). |

> **Build-time dependency finding:** `scripts/optimize-images.mjs` requires ImageMagick (`magick` or `convert`) or `ffmpeg` on `PATH` to generate responsive WebP images (`dist/portfolio/*.webp`) and favicons (`favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png`). Verify availability on the first Cloudflare Pages preview build before cutover.

---

## 3. Header Parity Mapping (`customHttp.yml` -> `public/_headers`)

Cloudflare Pages `_headers` uses `*` splats (not Amplify `**/*` globstars) and merges matching rules in order. Using `! Cache-Control` and `! Vary` detach directives prevents duplicate headers on static assets while guaranteeing clean URLs (`/`, `/blog/`, `/servicios/*`, `/privacy`, `/terms`, `/404`) inherit HTML revalidation and `Vary: Accept`.

| `customHttp.yml` Pattern | `public/_headers` Pattern | Headers Applied |
|---|---|---|
| `**/*` | `/*` | `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` |
| `**/*.html` | `/*` (inherited by all clean HTML routes & `.html`) | `Cache-Control: public, max-age=0, must-revalidate, s-maxage=300`, `Vary: Accept` |
| `**/*.md` | `/*.md` | `Content-Type: text/markdown; charset=utf-8` (inherits security, `Cache-Control`, `Vary: Accept` from `/*`) |
| `/assets/**` | `/assets/*` | `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=31536000, immutable` |
| `/portfolio/**` | `/portfolio/*` | `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=86400, s-maxage=31536000` |
| *(new explicit parity)* | `/fonts/*` | `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=31536000, immutable` |
| `/sitemap.xml` | `/sitemap.xml` | `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=3600, s-maxage=3600` |
| `/robots.txt` | `/robots.txt` | `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=3600, s-maxage=3600` |
| `/llms.txt` | `/llms.txt` | `Content-Type: text/plain; charset=utf-8`, `! Cache-Control`, `Cache-Control: public, max-age=3600, s-maxage=3600` (inherits `Vary: Accept`) |
| *(new explicit parity)* | `/feed.xml` | `Content-Type: application/rss+xml; charset=utf-8`, `! Cache-Control`, `! Vary`, `Cache-Control: public, max-age=3600, s-maxage=3600` |

### Why `public/_redirects` Was Not Added
- Shortlinks `/pedidos/` and `/consultas/` already use static HTML meta-refresh pages (`public/pedidos/index.html`, `public/consultas/index.html`) with favicons and `noindex, follow` verified by `scripts/verify-build.mjs`.
- Prerendered `dist/404.html` is automatically served by Cloudflare Pages with HTTP `404` for unknown routes.
- Clean URLs (`/privacy`, `/terms`, `/orbital-leads-gmail`, `/blog/`, etc.) are resolved natively by Cloudflare Pages.

---

## 4. Edge Routing, API Endpoints & Content Negotiation

### Primary Architecture: Cloudflare Pages Functions (`functions/`) + `public/_routes.json`
All Pages Functions reuse the single canonical implementation in `scripts/edge/cloudflare-worker-content-negotiation.js`:
- `functions/api/telemetry.js` -> `GET`/`POST`/`OPTIONS /api/telemetry` (first-party zero-cookie, zero-PII attention telemetry).
- `functions/api/lead-intake.js` -> `POST`/`OPTIONS /api/lead-intake` (validation, honeypot, rate-limit, tri-destination relay dispatch).
- `functions/_middleware.js` ->
  - Passes `/api/*`, non-GET/HEAD requests, and `isTunnelOrInfraPath()` (`/mcp`, `/mcp/*`, `/healthz`, `/healthz/*`, `/.well-known`, `/.well-known/*`) directly to `context.next()`.
  - Serves `/index.md` via `env.ASSETS.fetch()` on `/` or `/index.html` when `prefersMarkdown(Accept)` is true (`200`, `text/markdown; charset=utf-8`, `Vary: Accept`, security headers).
  - Serves `/404.md` via `env.ASSETS.fetch()` on `404` responses when `prefersMarkdown(Accept)` is true (`404`, `text/markdown; charset=utf-8`, `Vary: Accept`, security headers).
  - Guarantees security headers, `Vary: Accept`, and HTML `Cache-Control` parity on Function-handled responses (since Cloudflare Pages `_headers` only applies to direct static asset responses).
- `public/_routes.json` -> Excludes static assets (`/assets/*`, `/portfolio/*`, `/fonts/*`, favicons, `robots.txt`, `sitemap.xml`, `llms.txt`, `feed.xml`, `index.md`, `404.md`, `google466769daa2952733.html`) and infra paths (`/mcp`, `/mcp/*`, `/healthz`, `/healthz/*`, `/.well-known`, `/.well-known/*`) from Function invocations.

### Standalone Worker Compatibility (`scripts/edge/wrangler.jsonc`)
- Updated `routes[0]` to `orbitalframeworks.dev/*` (`zone_name: "orbitalframeworks.dev"`).
- **Precedence guard:** Do not attach the standalone Worker route simultaneously with Cloudflare Pages Functions on `orbitalframeworks.dev/*` to prevent double execution.

---

## 5. Domain & Contact Email Migration Summary

- **Updated to `https://orbitalframeworks.dev/`:**
  - `index.html` (canonical, hreflang, OG/Twitter tags, JSON-LD `@graph`)
  - `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt`, `public/index.md`, `public/404.md`, `public/feed.xml`, `public/consultas/index.html`, `public/pedidos/index.html`
  - `src/blogData.ts`, `src/blogB2B05Html.ts`, `src/servicesData.ts`
  - `scripts/prerender.mjs`, `scripts/verify-build.mjs`, `scripts/verify-production.mjs`, `scripts/verify-agent-production.mjs`, `scripts/serve-negotiation.mjs`, `scripts/process-inbound-lead.mjs`, `scripts/edge/cloudflare-worker-content-negotiation.js`, `scripts/edge/wrangler.jsonc`, `scripts/edge/README.md`
  - Tracked tests: `tests/agent-readiness.test.mjs`, `tests/analytics-funnel.test.mjs`, `tests/blog-linkedin-gate.test.mjs`, `tests/blog-prerender.test.mjs`, `tests/cro-integral-funnel-and-audit-v2.test.mjs`, `tests/proof-hub-visual-and-cta.test.mjs`, `tests/services-prerender.test.mjs`, plus new `tests/cloudflare-pages-readiness.test.mjs`.
- **Preserved untouched:**
  - `https://devspace.orbitalframeworks.qzz.io/mcp` (0 references in tracked files; `/mcp`, `/healthz`, `/.well-known/*` exclusions preserved in edge code and `_routes.json`).
  - Live contact mailbox `contact.orbitalframeworks@gmail.com` preserved across UI, JSON-LD, `llms.txt`, and default edge config; parameterized via `env.CONTACT_EMAIL` (edge) and `ORBITAL_CONTACT_EMAIL` (CLI) for post-cutover switch once a custom domain mailbox is provisioned.
  - Pre-existing concurrent LinkedIn social scripts (`scripts/blog-linkedin-gate.mjs`, `scripts/social-release-core.mjs`, `scripts/social-release-publisher.mjs`) left untouched to avoid clobbering concurrent edits; update their fallback `orbitalframeworks.qzz.io` URLs in a dedicated follow-up after cutover.

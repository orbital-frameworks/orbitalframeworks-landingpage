# Cloudflare Pages Cutover Checklist (`orbitalframeworks.dev`) — 2026-12-09

> **Status:** Local migration readiness completed and verified. No live deploy, DNS mutation, or `git push` has been executed.

---

## 1. Pre-Cutover Prerequisites

- [ ] **Git publication (authorized host surface):** Review `git diff`, commit the Cloudflare Pages readiness changes (keeping concurrent LinkedIn edits cleanly separated), and push to the target GitHub branch (`main`).
- [ ] **Domain & Cloudflare Zone:** Register `orbitalframeworks.dev` and onboard its authoritative DNS zone in Cloudflare.
- [ ] **DevSpace Isolation Check:** Confirm `https://devspace.orbitalframeworks.qzz.io/mcp` remains on its separate VPS/tunnel DNS record and is **not** modified during this cutover.
- [ ] **Keep AWS Amplify Active During Cutover:** Do not delete the existing AWS Amplify app or `amplify.yml` / `customHttp.yml` until `https://orbitalframeworks.dev/` passes all post-cutover smoke checks.

---

## 2. Exact Cloudflare Pages Project Configuration

In **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git**:

| Setting | Exact Value |
|---|---|
| **Project name** | `orbitalframeworks-landingpage` (or `orbitalframeworks`) |
| **Production branch** | `main` |
| **Framework preset** | `None` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Root directory** | `/` *(empty / repo root)* |

### Build & Runtime Environment Variables (Pages Settings -> Environment variables)

| Variable | Scope | Value / Notes |
|---|---|---|
| `NODE_VERSION` | Build (Production & Preview) | `22` (or `24`, matching local toolchain) |
| `SITE_ORIGIN` | Runtime (Production) | `https://orbitalframeworks.dev` *(also the code default)* |
| `CONTACT_EMAIL` | Runtime (Production) | `contact@orbitalframeworks.dev` *(default until custom mailbox is ready)* |
| `TELEGRAM_RELAY_URL` | Runtime (Secret, optional) | Existing Telegram relay webhook URL (if active) |
| `EMAIL_RELAY_URL` | Runtime (Secret, optional) | Existing email relay webhook URL (if active) |
| `ORBITAL_LEADS_RELAY_URL` | Runtime (Secret, optional) | Existing Orbital Leads intake webhook URL (if active) |

### First Preview Build Verification (`*.pages.dev`)
- [ ] Confirm `scripts/optimize-images.mjs` finds `magick`, `convert`, or `ffmpeg` in the Cloudflare Pages build image. *(If the selected Pages build image does not ship ImageMagick or FFmpeg, the build fails fast with a clear message; install/provide it or switch build image version before proceeding.)*
- [ ] Confirm `dist/_headers` and `dist/_routes.json` are deployed and active on the preview URL.
- [ ] Confirm Cloudflare Pages auto-detected `functions/_middleware.js`, `functions/api/telemetry.js`, and `functions/api/lead-intake.js`.

---

## 3. Custom Domain & Edge Binding (`orbitalframeworks.dev`)

- [ ] **Attach Apex Custom Domain:** In **Pages -> Custom domains -> Set up a custom domain**, add `orbitalframeworks.dev` and let Cloudflare create the proxied CNAME record automatically.
- [ ] **Optional `www` Redirect:** If `www.orbitalframeworks.dev` is desired, add it as a Custom Domain or configure a Cloudflare Redirect Rule (`https://www.orbitalframeworks.dev/*` -> `301 https://orbitalframeworks.dev/$1`).
- [ ] **SSL/TLS Mode:** Confirm Cloudflare SSL/TLS encryption mode is `Full (strict)` and Universal SSL certificate is `Active` for `orbitalframeworks.dev`.
- [ ] **Pages Functions vs Standalone Worker Precedence:**
  - **Recommended (Default):** Use the built-in Cloudflare Pages Functions (`functions/`) + `public/_routes.json`. **Do NOT** deploy or attach the standalone Worker route (`scripts/edge/wrangler.jsonc`) on `orbitalframeworks.dev/*` at the same time, to avoid double-execution.
  - **Fallback only:** If you ever disable `functions/`, deploy `scripts/edge/wrangler.jsonc` (`npx wrangler deploy --config scripts/edge/wrangler.jsonc`) for `orbitalframeworks.dev/*`.

---

## 4. Post-Cutover Smoke Checks

Run these checks immediately after `https://orbitalframeworks.dev/` resolves on Cloudflare Pages:

### Automated Verifiers
```bash
# 1. Production content, SEO, assets, and security headers
ORBITAL_PUBLIC_URL=https://orbitalframeworks.dev npm run verify:production

# 2. Agent readiness: HTML/Markdown negotiation, 404 Markdown, Vary: Accept, llms.txt, sitemap.xml
ORBITAL_PUBLIC_URL=https://orbitalframeworks.dev npm run verify:agents
```

### Manual Edge & API Probes
```bash
# 1. Home HTML + security headers + Vary: Accept + Cache-Control revalidation
curl -sSI -H "Accept: text/html" https://orbitalframeworks.dev/

# 2. Home Markdown negotiation (expect HTTP 200, Content-Type: text/markdown; charset=utf-8, Vary: Accept)
curl -sSI -H "Accept: text/markdown" https://orbitalframeworks.dev/

# 3. 404 HTML (expect HTTP 404, text/html)
curl -sSI -H "Accept: text/html" https://orbitalframeworks.dev/__smoke_404_check

# 4. 404 Markdown negotiation (expect HTTP 404, text/markdown; charset=utf-8, Vary: Accept)
curl -sSI -H "Accept: text/markdown" https://orbitalframeworks.dev/__smoke_404_check

# 5. Static asset immutable cache (replace with actual hashed filename from dist/assets/)
curl -sSI https://orbitalframeworks.dev/robots.txt
curl -sSI https://orbitalframeworks.dev/llms.txt

# 6. First-party telemetry endpoint (expect HTTP 200 {"ok":true,"service":"orbital-attention-telemetry",...})
curl -sS https://orbitalframeworks.dev/api/telemetry

# 7. Lead intake validation probe (expect HTTP 400 on invalid payload, confirming function is live without creating spam)
curl -sSi -X POST https://orbitalframeworks.dev/api/lead-intake \
  -H "Content-Type: application/json" \
  -d '{"contact":"invalid"}'
```

---

## 5. Post-Cutover Follow-Ups (Separate Changes)

1. **Professional Contact Email Switch:**
   - Currently `contact@orbitalframeworks.dev` remains the live verified mailbox everywhere (UI, JSON-LD, `llms.txt`, `index.md`, `404.md`, and `CONTACT_EMAIL` default).
   - Once a domain mailbox (e.g. Cloudflare Email Routing / Resend / Zoho) is configured and verified to send/receive, set `CONTACT_EMAIL` in Cloudflare Pages env vars and update visible copy/JSON-LD in a follow-up PR.
2. **Legacy Domain (`orbitalframeworks.qzz.io`) Redirect:**
   - After `orbitalframeworks.dev` is verified live, configure a `301` Cloudflare Redirect Rule from `https://orbitalframeworks.qzz.io/*` to `https://orbitalframeworks.dev/$1` (excluding any infra paths if applicable), while leaving `devspace.orbitalframeworks.qzz.io` untouched.
3. **Google Search Console & Analytics:**
   - Verify `orbitalframeworks.dev` as a Domain property in Google Search Console (via Cloudflare DNS TXT record) and submit `https://orbitalframeworks.dev/sitemap.xml`.
4. **Concurrent LinkedIn Social Scripts:**
   - After merging concurrent LinkedIn work, update fallback `orbitalframeworks.qzz.io` URLs in `scripts/blog-linkedin-gate.mjs`, `scripts/social-release-core.mjs`, and `scripts/social-release-publisher.mjs` to `orbitalframeworks.dev`.
5. **Decommission AWS Amplify (Optional, after stabilization):**
   - Only after `orbitalframeworks.dev` and 301 redirects have been stable, retire the AWS Amplify app and remove `amplify.yml` / `customHttp.yml` (updating `tests/agent-readiness.test.mjs` and `scripts/verify-build.mjs` accordingly).

---

## 6. Rollback Plan

- **Code / Function regression on Cloudflare Pages:** Use **Cloudflare Pages -> Deployments -> Rollback to previous deployment** (instant, atomic).
- **DNS / Cutover incident:** Keep `orbitalframeworks.qzz.io` serving from AWS Amplify (`amplify.yml` + `customHttp.yml` remain intact) until `orbitalframeworks.dev` is verified healthy.

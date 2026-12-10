# Content Negotiation Edge Architecture & Rollback Plan

## 1. Arquitectura de Hosting y Capa Edge (Cloudflare Pages)

Orbital Frameworks migra de AWS Amplify (`orbitalframeworks.qzz.io`) a **Cloudflare Pages** bajo el dominio canónico `https://orbitalframeworks.dev/` (conservando `amplify.yml` y `customHttp.yml` intactos hasta completar el cutover DNS).

- **Headers estáticos (`public/_headers` -> `dist/_headers`)**: mantiene paridad completa de seguridad (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), `Cache-Control`, `Vary: Accept` y `Content-Type` (`text/markdown; charset=utf-8` para `/*.md`, `text/plain; charset=utf-8` para `/llms.txt`, `application/rss+xml; charset=utf-8` para `/feed.xml`).
- **Exclusión de invocaciones (`public/_routes.json` -> `dist/_routes.json`)**: sirve assets estáticos (`/assets/*`, `/portfolio/*`, `/fonts/*`, favicons, `robots.txt`, `sitemap.xml`, `llms.txt`, `feed.xml`, `index.md`, `404.md`) y rutas de infraestructura (`/mcp/*`, `/healthz/*`, `/.well-known/*`) directamente sin consumir invocaciones de Pages Functions.

---

## 2. Ruta Principal en Cloudflare Pages: Pages Functions (`functions/`)

Los handlers de `functions/` importan directamente la lógica canónica desde `scripts/edge/cloudflare-worker-content-negotiation.js` (única fuente de verdad, sin duplicación):

- `functions/api/telemetry.js` -> `GET`/`POST`/`OPTIONS /api/telemetry` (telemetría first-party sin cookies ni PII).
- `functions/api/lead-intake.js` -> `POST`/`OPTIONS /api/lead-intake` (validación, honeypot, rate-limit, dispatch triple).
- `functions/_middleware.js`:
  1. **Home (`/` o `/index.html`)**: inspecciona `Accept` con `prefersMarkdown()` (RFC 9110 `q=`). Si prefiere `text/markdown`, sirve `/index.md` vía `env.ASSETS.fetch()` con HTTP 200, `Content-Type: text/markdown; charset=utf-8`, `Vary: Accept` y headers de seguridad.
  2. **404 para URL inexistente**: si el asset estático devuelve HTTP 404 y `prefersMarkdown()` es verdadero, sirve `/404.md` con HTTP 404, `Content-Type: text/markdown; charset=utf-8`, `Vary: Accept` y headers de seguridad.
  3. **Pass-through seguro**: deja pasar `/api/*`, `/mcp/*`, `/healthz/*`, `/.well-known/*` y métodos distintos de `GET`/`HEAD` sin negociación, garantizando `Vary: Accept` y encabezados de seguridad en respuestas HTML.

> **Importante (precedencia):** si el sitio corre en Cloudflare Pages con `functions/`, **NO** vincular simultáneamente el Worker standalone en `orbitalframeworks.dev/*` para evitar doble ejecución.

---

## 3. Alternativa Standalone Worker (`scripts/edge/wrangler.jsonc`)

El archivo `scripts/edge/wrangler.jsonc` se mantiene actualizado para `orbitalframeworks.dev/*` como artefacto versionado compatible si se requiriera desplegar como Worker independiente:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "orbitalframeworks-content-negotiation",
  "main": "cloudflare-worker-content-negotiation.js",
  "compatibility_date": "2026-10-15",
  "routes": [
    {
      "pattern": "orbitalframeworks.dev/*",
      "zone_name": "orbitalframeworks.dev"
    }
  ]
}
```

### Variables de entorno opcionales (Pages / Worker)
- `SITE_ORIGIN`: origen público (default: `https://orbitalframeworks.dev`).
- `CONTACT_EMAIL`: correo de copia de leads (default: `contact@orbitalframeworks.dev`; parametrizable tras configurar correo corporativo).
- `TELEGRAM_RELAY_URL`, `EMAIL_RELAY_URL`, `ORBITAL_LEADS_RELAY_URL`: destinos opcionales del pipeline de leads.

---

## 4. Plan de Rollback Inmediato y Reversible

1. En **Cloudflare Pages**: revertir al deployment previo desde *Deployments* (un clic, atómico) o conservar DNS apuntando al origen anterior mientras se diagnostica.
2. Si se usara el Worker standalone: desactivar la ruta `orbitalframeworks.dev/*` en *Workers & Pages > Triggers*.
3. Nunca tocar la infraestructura separada `https://devspace.orbitalframeworks.qzz.io/mcp` (VPS DevSpace).

---

## 5. Pruebas de Verificación de Endpoints Post-Cutover

La comprobación automática es `npm run verify:agents` (usa `ORBITAL_PUBLIC_URL` o por defecto `https://orbitalframeworks.dev`).

```bash
# 1. Home con Accept: text/html (HTTP 200, Content-Type: text/html, Vary: Accept)
curl -i -H "Accept: text/html" https://orbitalframeworks.dev/

# 2. Home con Accept: text/markdown (HTTP 200, Content-Type: text/markdown, Vary: Accept)
curl -i -H "Accept: text/markdown" https://orbitalframeworks.dev/

# 3. 404 con Accept: text/html (HTTP 404, Content-Type: text/html, Vary: Accept)
curl -i -L -H "Accept: text/html" https://orbitalframeworks.dev/ruta-inexistente-test

# 4. 404 con Accept: text/markdown (HTTP 404, Content-Type: text/markdown, Vary: Accept)
curl -i -L -H "Accept: text/markdown" https://orbitalframeworks.dev/ruta-inexistente-test

# 5. Telemetry health probe
curl -i https://orbitalframeworks.dev/api/telemetry
```

# HANDOFF VIVO — OVERHAUL LINKEDIN AUTOPILOT & ORBITALFRAMEWORKS.DEV
**Última actualización:** 2026-12-12 13:45 (Lima, PET -05)
**Estado actual:** **FASE 1 CERRADA Y ACTIVA EN PRODUCCIÓN (TIMERS REACTIVADOS PARA LUNES 2026-12-14 05:00 AM LIMA) + FASE 2.1 (EXTENSIONES PLAYWRIGHT) CONSTRUIDA Y VERIFICADA**
**Ubicación canónica en VPS:**
- `/srv/orbital/workspaces/orbitalframeworks-landingpage/docs/HANDOFF_LINKEDIN_OVERHAUL_LIVE.md`
- Espejo en worktree: `/srv/orbital/workspaces/orbitalframeworks-landingpage/tests/isolated-release-worktree/docs/HANDOFF_LINKEDIN_OVERHAUL_LIVE.md`

---

## 1. ESTADO OPERATIVO ACTUAL Y DIVISIÓN DE TRABAJO (GEMINI VS. CHATGPT)
- **Autopilot LinkedIn (`origin/main` commit `fba9fce`):**
  - Logo oscuro `docs/social/_shared/assets/logo-wordmark-dark.png` corregido preservando los símbolos `< >` en rojo oficial de Orbital Frameworks (`480×45`, `13.5 KB`, `382` px rojos) y texto/barra en `#102A43`.
  - Los **3 timers de systemd están ACTIVOS (`active/enabled`)**:
    - `orbital-linkedin-autopilot-produce.timer`: Lun `2026-12-14 10:00 UTC` (**05:00 AM Lima**)
    - `orbital-linkedin-autopilot-blog.timer`: Lun `2026-12-14 13:15 UTC` (**08:15 AM Lima**)
    - `orbital-linkedin-autopilot-social.timer`: Lun `2026-12-14 14:32 UTC` (**09:32 AM Lima**)
- **Fase 2.1 (Extensiones Playwright en `/srv/orbital/runtimes/private/social-release/bin/`) — COMPLETADA POR GEMINI:**
  1. `linkedin-metrics-collector.mjs` — **VERIFICADO EN VIVO**: recolectó `7 seguidores` y métricas reales de los 4 últimos posts (`inventario`: 19 imp / 10 clics / 52.63% CTR; `onboarding`: 10 imp / 0 clics; `compras`: 21 imp / 9 clics / 42.86% CTR; `cobranzas`: 9 imp / 0 clics) en `/srv/orbital/runtimes/private/social-release/state/performance_log.csv` y `performance_metrics.json`.
  2. `linkedin-invite-followers.mjs` — **VERIFICADO EN VIVO (Paso 1 solo lectura)**: al abrir el modal `Invitar a seguir`, LinkedIn mostró el bloqueo real **"Desbloquea las invitaciones a seguirte"** porque faltan completar 4 campos en la página de empresa (*Sector*, *Tamaño de la empresa*, *Sitio web* -> `https://orbitalframeworks.dev/`, *Resumen*). Una vez completados en LinkedIn Admin (`Editar página`), re-ejecutar `--mode inspect` leerá el saldo real exacto de créditos mensuales y `--mode invite --limit 10` invitará gradualmente priorizando ICP.
  3. `linkedin-company-comments.mjs` — **VERIFICADO EN `--dry-run`**: descubre posts B2B/operaciones/ERP/PYME Perú-LATAM (`--mode discover --notify-telegram`), bloquea estrictamente cualquier pitch comercial o URL (`pitchBlocked: true`), y publica como empresa (`actorCompanyId=134014070`) únicamente con `--mode comment` tras aprobación humana.
- **Tareas delegadas específicamente a ChatGPT (ver Secciones 5 y 6):**
  1. Conectar auto-deploy nativo **GitHub <-> Cloudflare Pages** (usando conectores de ChatGPT / Dashboard).
  2. Auditar de forma independiente los cambios de Fase 1 (`fba9fce`) y Fase 2.1 (`social-release/bin/`).
  3. Construir microdiagnóstico `/diagnostico/` + `/r/diagnostico` reutilizando `ContactCapturePanel.tsx`, `src/analytics.ts` y `functions/api/lead-intake.js`.
  4. Entregar firma HTML limpia para `contact@orbitalframeworks.dev` con enlace discreto a LinkedIn y `/diagnostico/`.

---

## 2. COMPLETADO Y VERIFICADO EN FASE 1 (NO REHACER)

### 2.1 Renderizador Centralizado CLI (`scripts/render-social-asset.mjs`)
- **Rutas:**
  - `/srv/orbital/workspaces/orbitalframeworks-landingpage/tests/isolated-release-worktree/scripts/render-social-asset.mjs`
  - Espejado en `/srv/orbital/workspaces/orbitalframeworks-landingpage/scripts/render-social-asset.mjs`
- **Capacidades verificadas:**
  - Modos `--mode carousel` (`slide-01..NN.png` 1080×1350, `feed-slide-01..NN.png` 432×540, PDF `< 450 KB`) y `--mode single` (`post-single-v1.png` 1080×1350, `feed-single-v1.png` 432×540).
  - Consume assets compartidos en `docs/social/_shared/` (sin duplicar PNGs de 1 MB por carpeta).
  - Directorios temporales escribibles `/tmp/orbital-chrome-render/{home,config,cache}` para evitar fallos `EROFS` de Chrome/Crashpad.
  - Validaciones DOM automáticas: dimensiones exactas `1080×1350`, 0 overflows/out-of-canvas, fuentes web cargadas, piso tipográfico estricto (`>= 24 px` cuerpo, `>= 16 px` badges), alfa real de Orbi + máximo `2` láminas con Orbi + 0 colisiones, peso PDF `<= 460,800 B` (`450 KB`).
  - Genera `render-manifest.json` (`schema: orbital.social-render-manifest.v2`, `status: QA_VERIFIED_READY`) con SHA-256 reales y métricas PDF (`bytes`, `imageXObjects`, `embeddedFonts`, `flateStreams`).

### 2.2 Comparativa Visual Antes vs. Después + Muestra Lunes (`auto-20261207`)
- **Carpeta carrusel claro:** `docs/social/auto-20261207/v2-light/` (en worktree y checkout principal)
- **Carpeta muestra Lunes 4:5:** `docs/social/auto-20261207/v2-light-single/` (en worktree y checkout principal)
- **Métricas verificadas (`v1` oscuro vs. `v2-light` claro):**
  - **ANTES (`v1/carousel-v1.pdf`):** `1,674,056 B` (`1,634.8 KB` / `1.67 MB`) | `83 Image XObjects` | `24` fuentes | `468` streams `FlateDecode` | Orbi en 4 láminas.
  - **DESPUÉS (`v2-light/carousel-v2-light.pdf`):** `294,079 B` (`287.2 KB`, **-82.4%**) | `6 Image XObjects` (**-92.8%**) | `21` fuentes | `282` streams `FlateDecode` | Orbi en 2 láminas (`minBody: 24px`, `minBadge: 18px`, 0 desbordes, 0 colisiones).
  - **Muestra Lunes (`v2-light-single/post-single-v1.png`):** `173,904 B` (`169.8 KB`), `1080×1350`, `minBody: 24px`, `minBadge: 18px`, 0 Orbi.
- **Envío Telegram (`Orbital Relay`) verificado:**
  - Resumen con métricas (`msg 2491`), `ANTES-carousel-v1-oscuro.pdf` (`msg 2492`), `DESPUES-carousel-v2-light.pdf` (`msg 2493`), comparativa Slide 1 (`msgs 2494–2495`), comparativa Slide 3 (`msgs 2496–2497`) y muestra Lunes 4:5 (`msg 2498`).

### 2.3 Endurecimiento de `orbital-linkedin-autopilot.mjs` y `linkedin-repost-personal.mjs`
- **Rutas runtime:** `/srv/orbital/runtimes/private/social-release/bin/`
- **Backups reversibles:** `orbital-linkedin-autopilot.mjs.bak-20261212` y `linkedin-repost-personal.mjs.bak-20261212`.
- **Cambios aplicados en `orbital-linkedin-autopilot.mjs`:**
  1. Eliminadas referencias residuales a `qzz.io`, `contact.orbitalframeworks@gmail.com` y `AMPLIFY_LIVE_200_TIMEOUT`.
  2. Rotación automática por día (Lima): Lunes -> `image`/`single` (`post-single-v1.png`), Miércoles -> `pdf`/`carousel` (`carousel-v1.pdf` `< 450 KB`), Viernes -> caso/arquitectura real (`enableQuoteRepostPrompt: true`).
  3. `buildSponsorPlan` actualizado al estilo editorial claro + obligación de ejecutar `node scripts/render-social-asset.mjs` (prohibido reescribir `render.mjs`).
  4. Registro automático de alias corto `/r/<alias>` en `functions/r/_registry.js` + normalización de `FIRST_COMMENT.md` y `docs/blog-linkedin-manifest.json` (`shortUrl`).
  5. Fallback automático a `wrangler pages deploy dist --project-name orbitalframeworks --branch main` (usando `/srv/orbital/secrets/private/cloudflare-pages.env`) si tras `git push` el artículo (`200`) o `/r/<alias>` (`302`) aún no están en vivo.
  6. Guardrails de host: bloqueo de slugs duplicados, verificación SHA-256 de `render-manifest.json` contra disco, límite `< 450 KB` en PDF, 0 URLs en cuerpo de post.
  7. Protocolo híbrido de viernes: `runPublishBlog` (08:15 AM Lima) envía aviso por Telegram antes de las 09:30 AM indicando archivo `/srv/orbital/runtimes/private/social-release/state/friday-repost-comment-<YYYYMMDD>.txt`; a las 09:32 AM `runPublishLinkedIn` usa *"Compartir con tus pensamientos"* si existe texto o cae automáticamente a repost silencioso.
- **Cambios aplicados en `linkedin-repost-personal.mjs`:**
  - Nueva función `repostPersonal({ postUrl, comment, verifySnippet, headless })` y flag CLI `--comment "<texto>"` (*"Compartir con tus pensamientos"*), manteniendo `repostPersonalNoText` como modo silencioso por defecto.
- **Validaciones ejecutadas en verde:**
  - `node /srv/orbital/runtimes/private/social-release/bin/orbital-linkedin-autopilot.mjs --dry-run` -> `DRY_RUN_PASS` (Lunes `2026-12-14`, Miércoles `2026-12-16`, Viernes `2026-12-18`, guardrails y derivación de alias).
  - `node /srv/orbital/runtimes/private/social-release/bin/orbital-linkedin-autopilot.mjs --check-permissions` -> `ALL_PERMISSIONS_VERIFIED`.
  - Los 3 timers de autopilot permanecen **PAUSADOS** (`inactive/disabled`).

---

## 3. INFRAESTRUCTURA BASE YA VERIFICADA (RESUMEN)
- **Dominio live:** `https://orbitalframeworks.dev/` (`HTTP/2 200`), redirect `301` desde `orbitalframeworks.qzz.io`, acortador `/r/<code>` (`functions/r/_registry.js`) LIVE en commit `bbb8a78`.
- **Cloudflare Pages:** proyecto `orbitalframeworks`, Account `ce0ea4ced1f8f2a80709af1903dd596f`, token en `/srv/orbital/secrets/private/cloudflare-pages.env`, `wrangler` en `/home/orbital-private/.npm/_npx/32026684e21afda6/node_modules/.bin/wrangler`.
- **Assets optimizados:** `docs/social/_shared/` (`logo-symbol-opt.png`, `logo-wordmark-dark.png`, `logo-wordmark-light.png`, 20 poses `orbi-01..20`, 4 fuentes `.woff2`).
- **Networking LinkedIn:** 3 timers activos (`discover`, `remind`, `send`), independientes de los 3 timers del autopilot.

---

## 4. CHECKLIST DE REACTIVACIÓN LIMPIA (SOLO TRAS "OK" EXPLÍCITO DEL USUARIO)
Antes del lunes **2026-12-14 a las 05:00 AM (Lima)**:
1. Commitear y pushear `scripts/render-social-asset.mjs` (y `docs/social/_shared/` si el usuario desea versionarlo en `main`) desde `isolated-release-worktree` a `origin/main` (y sincronizar checkout principal con cuidado de archivos locales).
2. Reactivar los 3 timers del autopilot:
   ```bash
   systemctl --user enable --now \
     orbital-linkedin-autopilot-produce.timer \
     orbital-linkedin-autopilot-blog.timer \
     orbital-linkedin-autopilot-social.timer
   systemctl --user list-timers --all | grep autopilot
   ```
3. Verificar que el lunes 05:00 AM dispare en modo `single` (imagen única `4:5` fondo claro), 08:15 AM publique blog + `/r/<alias>` y 09:32 AM publique en LinkedIn + repost silencioso.

---

## 5. PENDIENTES DE FASE 2 (SEMANA ENTRANTE — CON AUTOPILOT VALIDADO)

### Tarea 2.1 — Extensiones en `/srv/orbital/runtimes/private/social-release/bin/` (Playwright propio)
1. **`linkedin-metrics-collector.mjs`:** leer impresiones, reacciones, comentarios y reposts de los últimos posts de *Orbital Frameworks*, volcar en `performance_log.csv` real y cruzar con clics de `/r/<code>` / GA4.
2. **`linkedin-invite-followers.mjs`:**
   - Paso 1 obligatorio: inspeccionar panel admin de *Orbital Frameworks* vía Playwright para leer el **saldo exacto real de créditos mensuales** (no asumir 250) y filtros disponibles.
   - Paso 2: invitar gradualmente conexiones ICP de 1.º grado aceptadas desde `orbital-linkedin-networking.mjs` con rate-limit estricto y estado local anti-duplicados.
3. **`linkedin-company-comments.mjs` (Martes y Jueves):**
   - Identificar posts relevantes de logística, operaciones, ERP o gestión PYME en Perú/LATAM.
   - Redactar comentarios estrictamente técnicos que aporten valor (**PROHIBIDO** tono comercial, pitch o links) y enviar 2–3 candidatos + borrador breve por Telegram para aprobación en 1 toque antes de comentar como empresa.

### Tarea 2.2 — Microdiagnóstico / Quiz Funnel (`/diagnostico/` + `/r/diagnostico`)
- Construir ruta `/diagnostico/` ligera en `orbitalframeworks-landingpage` reutilizando `ContactCapturePanel.tsx`, `src/analytics.ts` y `functions/api/lead-intake.js`:
  - 4–6 preguntas de opción múltiple (cuello de botella, dónde vive hoy el dato, volumen semanal, urgencia, tamaño de equipo).
  - Diagnóstico inmediato útil en pantalla + captura vía `/api/lead-intake` con alerta Telegram `< 5 min`.
  - Registrar `/r/diagnostico` en `functions/r/_registry.js` para alternar con `/r/<articulo>` en primer comentario y medir conversión.

### Tarea 2.3 — Tráfico Inverso Adicional
- Entregar firma HTML limpia para `contact@orbitalframeworks.dev` con enlace discreto a la página de LinkedIn y `/diagnostico/`.

---

## 6. MINI-HANDOFF INDEPENDIENTE — AUTO-DEPLOY GITHUB <-> CLOUDFLARE PAGES (OPCIONAL, NO BLOQUEA AUTOPILOT)
*(Para ejecutar en Cloudflare Dashboard o desde ChatGPT con conectores GitHub/Cloudflare si se desea auto-deploy en pushes manuales; el autopilot ya cuenta con fallback automático vía `wrangler pages deploy`.)*

- **Estado actual:** El proyecto Cloudflare Pages `orbitalframeworks` está en modo **Direct Upload** (`source: undefined`). Cloudflare no permite convertir un proyecto Direct Upload en Git-connected vía API token sin instalar/autorizar la Cloudflare Pages GitHub App.
- **Datos verificados del proyecto:**
  - Account ID: `ce0ea4ced1f8f2a80709af1903dd596f`
  - Project name: `orbitalframeworks` (`orbitalframeworks.pages.dev`)
  - Custom domains activos: `orbitalframeworks.dev`, `www.orbitalframeworks.dev` (Zone ID `.dev`: `f54ce85be7e8a42861f3dcf5085faaec` | Zone ID `.qzz.io`: `c544b37a6a1e081764c86f901b15103f`)
  - Repo GitHub: `OrbitalFrameworks/orbitalframeworks-landingpage`, branch `main`
  - Build command: `npm run build` | Output directory: `dist` | Functions: `functions/` (`_middleware.js`, `api/telemetry.js`, `api/lead-intake.js`, `r/[code].js`, `r/index.js`)
  - Restricción crítica: **NO** usar GitHub Actions en la organización `OrbitalFrameworks` (política de cuota de minutos).
- **Precaución al migrar de Direct Upload a Git-connected:**
  - Si Cloudflare exige crear un proyecto nuevo conectado a Git para luego mover los dominios `orbitalframeworks.dev` y `www.orbitalframeworks.dev`, verificar primero en el nuevo `*.pages.dev` que responden `200` `/`, `/empresas/`, `/api/telemetry` y `302` `/r/inventario` antes de mover los custom domains y mantener la misma configuración de variables de entorno/secretos.

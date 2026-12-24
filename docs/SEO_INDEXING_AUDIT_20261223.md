# Search Console — revisión de migración e indexabilidad

Fecha: 2026-12-23, Lima. Base Git: `d75738fcb6bd5c40a5ef0d29f23ae75f81865a48`.

## Avisos originales

- 13 de diciembre: propiedad `orbitalframeworks.dev`, Google eligió otra canónica y páginas con redirección.
- 16 de diciembre: propiedad nueva, 404 y alternativas con canónica adecuada; aviso separado de canónica elegida por Google distinta de la declarada para URLs del sitemap.
- 20 de diciembre: propiedades de dominio y prefijo de URL de `orbitalframeworks.qzz.io`, páginas con redirección.

Los avisos de .dev llegaron a las tres cuentas de Gmail conectadas; los de .qzz.io a la cuenta empresarial. Los correos no incluyen ejemplos de URLs afectadas.

## Evidencia directa de producción

GET del sitemap publicado, auditoría HTML de todas sus entradas sin seguir redirecciones y recorrido de enlaces internos, ejecutados desde DevSpace:

| Comprobación | Resultado |
|---|---|
| Sitemap público | HTTP 200, 34 URLs, todas en el dominio .dev |
| Destinos del sitemap | 34/34 HTTP 200, una canónica exacta, sin noindex observado |
| Migración .qzz.io | 34/34 redirecciones 301 a la URL equivalente en .dev, conservando UTM |
| HTTP y /index.html | 301 a HTTPS y 308 a /, respectivamente |
| www y pages.dev | HTTP 200, canónica a https://orbitalframeworks.dev/ |
| /privacy/ y /terms/ | HTTP 200, canónicas sin barra final |
| /r/diagnostico | 302 a /diagnostico/ con UTM y X-Robots-Tag noindex, nofollow |
| /casos/veterp/ | 404 intencional, ruta retirada |
| URL inexistente de prueba | 404 con noindex |
| /cdn-cgi/l/email-protection | 404 observado en enlace generado por protección de correo de Cloudflare, no una página comercial |
| /empresas/ y /crear-producto/ | 200, canónicas propias, fuera del sitemap; variantes comerciales de la home |

El sitemap de origen antiguo sigue registrado en ambas propiedades antiguas: última descarga informada por Search Console 2026-12-21, cero errores y advertencias de procesamiento. La inspección de su home informa indexada con último rastreo el 2026-12-07, anterior a los avisos; no contradice el 301 actual.

## Decisión

Conservar las redirecciones y exclusiones legítimas. No convertir 404 en 200, no redirigir masivamente a la home, no cambiar canónicas ni añadir variantes comerciales al sitemap solo para reducir avisos. Las páginas /empresas/ y /crear-producto/ comparten gran parte de su contenido con la home (similitud aproximada de palabras 91,7% y 88,6% mediante SequenceMatcher); requieren una decisión de posicionamiento y evidencia de Google antes de alterar su indexabilidad.

Se amplía el verificador existente `npm run verify:production` con comprobaciones individuales de estado, contenido HTML, canónica y noindex de cada URL del sitemap. No se modifica el despliegue ni el contenido público.

## Pendiente de acceso a Search Console

Windsor.ai solo tiene autorizadas las propiedades antiguas y wasy.store; la propiedad sc-domain:orbitalframeworks.dev devuelve cuenta no disponible. El navegador de herramientas redirige a inicio de sesión. No es posible confirmar el número ni los ejemplos de exclusiones actuales de .dev, la canónica elegida por Google o el estado de cambio de dirección.

Con acceso a la propiedad nueva: consultar el informe de indexación, revisar URLs 404 y duplicadas del sitemap, comparar la fecha de rastreo y la canónica elegida, y corregir únicamente discrepancias reales. Revisar que el sitemap nuevo esté enviado y que el cambio de dirección desde el dominio anterior esté registrado; no retirar prematuramente los 301.

Referencias: https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes y https://support.google.com/webmasters/answer/7440203.

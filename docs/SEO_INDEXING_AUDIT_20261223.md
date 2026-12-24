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

## Cierre de auditoría directa en Search Console — 2026-12-23

Acceso directo a la propiedad `sc-domain:orbitalframeworks.dev`, sin intermediarios. Informe actualizado el 20 de diciembre: 32 URLs indexadas, 13 excluidas. Se revisaron los ejemplos de las cinco categorías (13/13):

| Categoría | URLs | Decisión |
|---|---|---|
| Canónica alternativa adecuada (7) | Host `www`: `/`, `/privacy`, `/terms`, `/evidencia/`, `/blog/`, `/blog/corte-accesos/`, `/blog/fuente-unica-de-verdad-datos-operativos-silos-empresariales/` | Conservar, Google reconoce la canónica adecuada. |
| Redirección (2) | HTTP de apex y www, ambos `/` | Intencional; preservar HTTPS. |
| 404 (1) | `/cdn-cgi/l/email-protection` | Endpoint de Cloudflare, no contenido comercial. |
| Rastreada sin indexar (1) | `/feed.xml` | RSS, no página de búsqueda. |
| Duplicada con otra canónica (2) | Apex `/` y `/privacy` | Google aún seleccionaba las rutas equivalentes de .qzz.io (rastreo 11 dic); ambas declaran .dev, permiten rastreo/indexación y responden correctamente. Se solicitó indexación individual el 23 dic; Google confirmó ambas solicitudes. |

Sitemap nuevo enviado el 10 dic, leído el 22 dic, estado Correcto, 34 páginas descubiertas. Banner de traslado activo en la propiedad nueva. No reenviar sitemap ni repetir el traslado. El verificador ampliado se ejecutó de nuevo en producción el 23 dic con salida 0; 34/34 destinos correctos, canónicas exactas y sin noindex. La selección definitiva de la canónica e indexación depende del nuevo rastreo de Google; no se afirma que ya se hayan indexado las dos páginas.

No se cambió contenido ni DNS. El 23 dic (Lima), con autorización del owner, se retiró únicamente el sitio legacy de GitHub Pages (sin dominio personalizado; API DELETE 204 y GET 404). La web oficial continuó respondiendo HTTP 200 desde Cloudflare. El workflow dinámico residual rechazó la desactivación individual (422); se deshabilitó Actions a nivel de este repositorio y se verificó `enabled=false`, para respetar la política de no ejecutar Actions en la organización. La integración se limita a este informe y al verificador, sin cambios de contenido ni despliegue manual.

Referencias: https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes y https://support.google.com/webmasters/answer/7440203.

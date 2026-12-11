import { DEFAULT_ORIGIN, resolveShortLink, buildShortRedirectUrl } from './_registry.js'

const BASE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export async function onRequest(context) {
  const { request, env, params } = context

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: {
        ...BASE_HEADERS,
        Allow: 'GET, HEAD',
        'Cache-Control': 'no-store',
      },
    })
  }

  const rawCode = Array.isArray(params?.code) ? params.code[0] : params?.code
  const entry = resolveShortLink(rawCode)
  const siteOrigin = (env?.SITE_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '')

  if (!entry) {
    return new Response('Short link not found', {
      status: 404,
      headers: {
        ...BASE_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    })
  }

  const reqUrl = new URL(request.url)
  const destination = buildShortRedirectUrl(entry, {
    origin: siteOrigin,
    searchParams: reqUrl.searchParams,
  })

  return new Response(null, {
    status: 302,
    headers: {
      ...BASE_HEADERS,
      Location: destination,
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
  })
}

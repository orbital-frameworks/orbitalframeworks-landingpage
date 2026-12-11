import { DEFAULT_ORIGIN } from './_registry.js'

export async function onRequest(context) {
  const { request, env } = context
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: {
        Allow: 'GET, HEAD',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    })
  }
  const siteOrigin = (env?.SITE_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '')
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${siteOrigin}/blog/`,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'public, max-age=300',
    },
  })
}

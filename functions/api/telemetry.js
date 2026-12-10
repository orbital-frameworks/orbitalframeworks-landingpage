import { handleTelemetry } from '../../scripts/edge/cloudflare-worker-content-negotiation.js'

/**
 * Cloudflare Pages Function: /api/telemetry
 * Reuses the canonical first-party zero-cookie, zero-PII telemetry handler.
 */
export async function onRequest(context) {
  return handleTelemetry(context.request, context.env, context)
}

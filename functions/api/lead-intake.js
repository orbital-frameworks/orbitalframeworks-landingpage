import { handleLeadIntake } from '../../scripts/edge/cloudflare-worker-content-negotiation.js'

/**
 * Cloudflare Pages Function: /api/lead-intake
 * Reuses the canonical triple-intake lead capture handler.
 */
export async function onRequest(context) {
  return handleLeadIntake(context.request, context.env, context)
}

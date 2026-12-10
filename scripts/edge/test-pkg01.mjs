import test from 'node:test'
import assert from 'node:assert/strict'
import workerModule, {
  prefersMarkdown,
  isTunnelOrInfraPath,
  validateLeadPayload,
  sanitizeTelemetryPayload,
  handleTelemetry,
  handleLeadIntake,
  isRateLimited,
} from './cloudflare-worker-content-negotiation.js'
import {
  validateInboundLead,
  transformToOpportunity,
  formatTelegramMessage,
  formatEmailPayload,
  processInboundLead,
} from '../process-inbound-lead.mjs'

test('PKG-01 Edge Shield, Observability & Triple-Intake Suite', async (t) => {
  await t.test('1. Tunnel and Infrastructure Path Exclusion', () => {
    assert.equal(isTunnelOrInfraPath('/mcp'), true)
    assert.equal(isTunnelOrInfraPath('/mcp/v1'), true)
    assert.equal(isTunnelOrInfraPath('/healthz'), true)
    assert.equal(isTunnelOrInfraPath('/healthz/live'), true)
    assert.equal(isTunnelOrInfraPath('/.well-known/oauth-authorization-server'), true)
    assert.equal(isTunnelOrInfraPath('/.well-known/assetlinks.json'), true)

    assert.equal(isTunnelOrInfraPath('/'), false)
    assert.equal(isTunnelOrInfraPath('/servicios/desarrollo-software-medida/'), false)
    assert.equal(isTunnelOrInfraPath('/casos/wasy/'), false)
    assert.equal(isTunnelOrInfraPath('/blog/'), false)
  })

  await t.test('2. Telemetry Payload Sanitization and PII Filtering', () => {
    // Normal telemetry
    const cleanPayload = {
      event: 'scroll_depth',
      path: '/servicios/desarrollo-software-medida/',
      depth: 50,
      timestamp: 1762638000000,
      lane: 'b2b_ops',
    }
    const cleanResult = sanitizeTelemetryPayload(cleanPayload)
    assert.equal(cleanResult.event, 'scroll_depth')
    assert.equal(cleanResult.depth, 50)
    assert.equal(cleanResult.lane, 'b2b_ops')
    assert.equal(Boolean(cleanResult.ignored), false)

    // Telemetry reporting an infra/tunnel path must be ignored
    const tunnelPayload = {
      event: 'page_view',
      path: '/mcp/tools',
      timestamp: Date.now(),
    }
    const tunnelResult = sanitizeTelemetryPayload(tunnelPayload)
    assert.equal(tunnelResult.ignored, true)
    assert.equal(tunnelResult.reason, 'tunnel_or_infra_path')

    // Telemetry containing PII must be dropped
    const piiPayload = {
      event: 'contact_intent',
      path: '/?email=gerente@empresa.pe',
      timestamp: Date.now(),
    }
    const piiResult = sanitizeTelemetryPayload(piiPayload)
    assert.equal(piiResult.ignored, true)
    assert.equal(piiResult.reason, 'pii_detected_and_dropped')
  })

  await t.test('3. /api/telemetry Edge Endpoint (GET, OPTIONS, POST)', async () => {
    // OPTIONS preflight
    const optReq = new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'OPTIONS' })
    const optRes = await handleTelemetry(optReq)
    assert.equal(optRes.status, 204)
    assert.equal(optRes.headers.get('Access-Control-Allow-Origin'), '*')

    // GET status probe
    const getReq = new Request('https://orbitalframeworks.dev/api/telemetry', { method: 'GET' })
    const getRes = await handleTelemetry(getReq)
    assert.equal(getRes.status, 200)
    const getBody = await getRes.json()
    assert.equal(getBody.ok, true)
    assert.equal(getBody.status, 'active')

    // POST valid telemetry event
    const postReq = new Request('https://orbitalframeworks.dev/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'section_dwell',
        path: '/casos/wasy/',
        dwell_ms: 3500,
        section_id: 'impacto-operativo',
        lane: 'product_idea',
      }),
    })
    const postRes = await handleTelemetry(postReq)
    assert.equal(postRes.status, 200)
    const postBody = await postRes.json()
    assert.equal(postBody.ok, true)
    assert.equal(postBody.status, 'recorded')
    assert.equal(postBody.count, 1)
  })

  await t.test('4. /api/lead-intake Validation, Honeypot and Schema', async () => {
    // Valid B2B lead
    const validB2b = {
      contact: 'gerencia@distribuidora.pe',
      lane: 'b2b_ops',
      message: 'Necesitamos automatizar notas de pedido y stock.',
      source_page: '/servicios/sistemas-web/',
    }
    const valB2b = validateLeadPayload(validB2b)
    assert.equal(valB2b.valid, true)
    assert.equal(valB2b.isSpam, false)
    assert.equal(valB2b.sanitized.lane, 'b2b_ops')
    assert.equal(valB2b.sanitized.contactType, 'email')

    // Valid Product Idea lead with phone
    const validIdea = {
      contact: '+51 987 654 321',
      lane: 'product_idea',
      message: 'Quiero desarrollar un MVP de app móvil para reservas.',
      source_page: '/casos/checkio/',
    }
    const valIdea = validateLeadPayload(validIdea)
    assert.equal(valIdea.valid, true)
    assert.equal(valIdea.isSpam, false)
    assert.equal(valIdea.sanitized.lane, 'product_idea')
    assert.equal(valIdea.sanitized.contactType, 'phone')

    // Honeypot spam trap
    const spamLead = {
      contact: 'spambot@crypto.ru',
      lane: 'b2b_ops',
      honeypot: 'click here http://spam.ru',
    }
    const valSpam = validateLeadPayload(spamLead)
    assert.equal(valSpam.valid, true)
    assert.equal(valSpam.isSpam, true)
    assert.equal(valSpam.reason, 'honeypot_triggered')

    // Invalid contact input
    const invalidContact = {
      contact: 'not_an_email_or_phone',
      lane: 'b2b_ops',
    }
    const valInv = validateLeadPayload(invalidContact)
    assert.equal(valInv.valid, false)
  })

  await t.test('5. POST /api/lead-intake Edge Worker Dispatch Simulation', async () => {
    let telegramDispatched = false
    let emailDispatched = false
    let leadsDispatched = false

    const mockEnv = {
      TELEGRAM_RELAY_URL: 'https://relay.orbitalframeworks.local/telegram',
      EMAIL_RELAY_URL: 'https://relay.orbitalframeworks.local/email',
      ORBITAL_LEADS_RELAY_URL: 'https://relay.orbitalframeworks.local/orbital-leads',
    }

    const originalFetch = globalThis.fetch
    try {
      globalThis.fetch = async (url, opts) => {
        const u = url.toString()
        if (u.includes('/telegram')) {
          telegramDispatched = true
          return new Response(JSON.stringify({ ok: true }), { status: 200 })
        }
        if (u.includes('/email')) {
          emailDispatched = true
          return new Response(JSON.stringify({ ok: true }), { status: 200 })
        }
        if (u.includes('/orbital-leads')) {
          leadsDispatched = true
          return new Response(JSON.stringify({ ok: true }), { status: 200 })
        }
        return originalFetch(url, opts)
      }

      const req = new Request('https://orbitalframeworks.dev/api/lead-intake', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cf-connecting-ip': '200.48.100.1',
        },
        body: JSON.stringify({
          contact: 'director@industria.pe',
          lane: 'b2b_ops',
          message: 'Solicitud de diagnóstico para módulo de almacén.',
          source_page: '/servicios/desarrollo-software-medida/',
        }),
      })

      const res = await handleLeadIntake(req, mockEnv)
      assert.equal(res.status, 200)
      const data = await res.json()
      assert.equal(data.ok, true)
      assert.equal(data.status, 'success')
      assert.ok(data.lead_id.startsWith('inbound-b2b_ops-'))

      assert.equal(telegramDispatched, true, 'Must dispatch to Telegram Relay')
      assert.equal(emailDispatched, true, 'Must dispatch copy to contact@orbitalframeworks.dev')
      assert.equal(leadsDispatched, true, 'Must dispatch structured record to Orbital Leads')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  await t.test('6. Inbound Lead Transformation to Orbital Leads Schema', () => {
    const input = {
      contact: 'fundador@wasy-app.pe',
      lane: 'product_idea',
      message: 'Queremos escalar la versión móvil y sincronizar catálogo en tiempo real.',
      source_page: '/casos/wasy/',
    }

    const val = validateInboundLead(input)
    assert.equal(val.valid, true)

    const opportunity = transformToOpportunity(val.sanitized, { status: 'READY_FOR_REVIEW' })
    assert.equal(opportunity.version, 1)
    assert.equal(opportunity.source_monitor, 'Orbital Landing Page Inbound')
    assert.equal(opportunity.buyer_context, 'DIRECT_INBOUND')
    assert.equal(opportunity.status, 'READY_FOR_REVIEW')
    assert.equal(opportunity.lane, 'product_idea')
    assert.ok(opportunity.observed_fact.includes('fundador@wasy-app.pe'))
    assert.ok(opportunity.commercial_hypothesis.includes('MVP'))
    assert.equal(opportunity.contact_routes[0].kind, 'email')
    assert.equal(opportunity.contact_routes[0].value, 'fundador@wasy-app.pe')

    const tgMsg = formatTelegramMessage(val.sanitized, opportunity.opportunity_id)
    assert.ok(tgMsg.includes('🚀 *Nuevo Lead en Orbital Frameworks*'))
    assert.ok(tgMsg.includes('Nueva Idea / Producto Digital'))
    assert.ok(tgMsg.includes('fundador@wasy-app.pe'))

    const email = formatEmailPayload(val.sanitized, opportunity.opportunity_id)
    assert.equal(email.to, 'contact@orbitalframeworks.dev')
    assert.ok(email.subject.includes('[Lead Orbital] Nueva Idea / Producto Digital'))
  })

  await t.test('7. Edge Worker Routing (fetch dispatcher)', async () => {
    // A. Request to /api/telemetry via Worker.fetch
    const reqTel = new Request('https://orbitalframeworks.dev/api/telemetry', {
      method: 'GET',
    })
    const resTel = await workerModule.fetch(reqTel)
    assert.equal(resTel.status, 200)
    const telJson = await resTel.json()
    assert.equal(telJson.service, 'orbital-attention-telemetry')

    // B. Request to /api/lead-intake via Worker.fetch
    const reqLead = new Request('https://orbitalframeworks.dev/api/lead-intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact: '+51 911 222 333',
        lane: 'product_idea',
        message: 'Consulta directa',
      }),
    })
    const resLead = await workerModule.fetch(reqLead)
    assert.equal(resLead.status, 200)
    const leadJson = await resLead.json()
    assert.equal(leadJson.ok, true)
    assert.equal(leadJson.status, 'success')

    // C. Non-API POST request passes through to origin
    const originalFetch = globalThis.fetch
    try {
      globalThis.fetch = async (req) => {
        return new Response('Amplify Origin Response', { status: 200 })
      }
      const reqPostOrigin = new Request('https://orbitalframeworks.dev/algun-recurso', {
        method: 'POST',
        body: 'algo',
      })
      const resPostOrigin = await workerModule.fetch(reqPostOrigin)
      assert.equal(resPostOrigin.status, 200)
      const textOrigin = await resPostOrigin.text()
      assert.equal(textOrigin, 'Amplify Origin Response')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  await t.test('8. First-Party Attention Map and Clarity Consent-Aware Contracts in src/analytics.ts', async () => {
    // Setup synthetic DOM and storage environment
    const storage = new Map()
    globalThis.localStorage = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
      clear: () => storage.clear(),
    }

    const dataLayer = []
    const telemetryDispatches = []
    globalThis.window = {
      dataLayer,
      location: {
        href: 'https://orbitalframeworks.dev/servicios/desarrollo-software-medida/',
        pathname: '/servicios/desarrollo-software-medida/',
        origin: 'https://orbitalframeworks.dev',
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    }

    const appendedScripts = []
    globalThis.document = {
      title: 'Desarrollo de Software a Medida | Orbital Frameworks',
      referrer: '',
      querySelector: (selector) => {
        if (selector.includes('data-clarity-id')) {
          return appendedScripts.find((s) => s.dataset?.clarityId) || null
        }
        if (selector.includes('data-ga4-id')) {
          return appendedScripts.find((s) => s.dataset?.ga4Id) || null
        }
        return null
      },
      createElement: (tag) => {
        const el = { tagName: tag.toUpperCase(), dataset: {} }
        return el
      },
      head: {
        append: (el) => appendedScripts.push(el),
      },
      removeEventListener: () => {},
      addEventListener: () => {},
      documentElement: { scrollHeight: 2000, scrollTop: 0 },
      visibilityState: 'visible',
    }

    globalThis.navigator.sendBeacon = (url, blob) => {
      telemetryDispatches.push({ url, type: 'sendBeacon' })
      return true
    }

    const analytics = await import('../../src/analytics.ts')

    // Initial unconsented state
    storage.clear()
    assert.equal(analytics.isConsentGranted(), false)

    // First-party attention tracking works even without cookie consent
    analytics.trackLaneSelection('b2b_ops')
    assert.equal(analytics.getSelectedLane(), 'b2b_ops')
    assert.ok(telemetryDispatches.length >= 1, 'First-party telemetry must be dispatched without cookies/consent')

    // GA4 dataLayer remains unpopulated without consent
    assert.equal(dataLayer.length, 0, 'GA4 dataLayer must not receive events without consent')

    // Contact intent emits first-party telemetry
    const initialDispatches = telemetryDispatches.length
    analytics.trackContactIntent('copy_email', { source_page: '/servicios/desarrollo-software-medida/' })
    assert.ok(telemetryDispatches.length > initialDispatches, 'Contact intent must emit first-party telemetry')
    assert.equal(dataLayer.length, 0, 'GA4 dataLayer still 0 without consent')

    // Grant consent -> Loads GA4 + Clarity (if configured)
    analytics.grantAnalyticsConsent()
    assert.equal(analytics.isConsentGranted(), true)
  })
})


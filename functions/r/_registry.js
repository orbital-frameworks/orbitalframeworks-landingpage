/**
 * Central short-link registry for Orbital Frameworks (/r/<code>).
 * Keeps social comments and bios clean while preserving complete GA4 UTM attribution.
 */
export const DEFAULT_ORIGIN = 'https://orbitalframeworks.dev'

export const SHORT_LINKS = Object.freeze({
  'precio-pactado': {
    slug: 'precio-pactado-pedidos-b2b',
    campaign: 'camp_precio_pactado_pedidos_b2b',
  },
  'cambio-alcance': {
    slug: 'cambios-alcance-servicios-b2b',
    campaign: 'camp_cambios_alcance_servicios_b2b',
  },
  'entrega-confirmada': {
    slug: 'confirmacion-recepcion-entregas-b2b',
    campaign: 'camp_confirmacion_recepcion_entregas_b2b',
  },
  'revision-feed': {
    slug: 'qa-visual-piezas-linkedin-pyme',
    campaign: 'camp_qa_visual_piezas_linkedin',
  },
  'enlaces-cortos': {
    slug: 'enlaces-cortos-propios-atribucion-campanas-b2b',
    campaign: 'camp_enlaces_cortos_b2b',
  },
  'corte-accesos': {
    slug: 'corte-accesos',
    campaign: 'camp_corte_accesos',
  },
  diagnostico: {
    slug: 'diagnostico',
    pathname: '/diagnostico/',
    campaign: 'camp_diagnostico_operativo',
  },
  inventario: {
    slug: 'digitalizacion-inventario-tiempos-reales-pyme',
    campaign: 'camp_inventario_tiempo_real_pyme',
  },
  onboarding: {
    slug: 'onboarding-clientes-b2b-traspaso-ventas-operaciones',
    campaign: 'camp_onboarding_ventas_operaciones_b2b',
  },
  compras: {
    slug: 'control-compras-internas-aprobaciones-b2b-trazables',
    campaign: 'camp_control_compras_aprobaciones_b2b',
  },
  cobranzas: {
    slug: 'conciliacion-cobranzas-pagos-b2b-control-flujo',
    campaign: 'camp_conciliacion_cobranzas_b2b',
  },
  cotizaciones: {
    slug: 'cotizaciones-sin-seguimiento-control-comercial-b2b',
    campaign: 'camp_cotizaciones_seguimiento_b2b',
  },
  procesos: {
    slug: 'automatizar-vs-redisenar-proceso-operativo-regla-proceso-roto',
    campaign: 'camp_automatizar_vs_redisenar_b2b',
  },
  mvp: {
    slug: 'mvp-para-software-interno-b2b-como-validar-sin-sobreingenieria',
    campaign: 'camp_mvp_software_interno_b2b',
  },
  silos: {
    slug: 'fuente-unica-de-verdad-datos-operativos-silos-empresariales',
    campaign: 'camp_fuente_unica_verdad_b2b',
  },
  legacy: {
    slug: 'integracion-sistemas-legacy-con-apis-modernas-sin-rehacer-todo',
    campaign: 'camp_integracion_legacy_apis_b2b',
  },
  proveedores: {
    slug: 'criterios-evaluacion-seleccion-proveedores-software-a-medida',
    campaign: 'camp_seleccion_proveedores_software_b2b',
  },
  briefing: {
    slug: 'como-hacer-un-briefing-tecnico-de-software-b2b',
    campaign: 'camp_briefing_tecnico_software_b2b',
  },
  lisa: {
    slug: 'lisa-serums-mapa-datos-automatizacion',
    campaign: 'camp_lisa_case_20261105',
  },
  asistencia: {
    slug: 'digitalizacion-asistencia-personal-campo-trazabilidad',
    campaign: 'camp_field_staff_tracking',
  },
  consultas: {
    slug: 'web-con-visitas-pero-sin-consultas',
    campaign: 'camp_web_visitas_contactos',
  },
  pedidos: {
    slug: 'integracion-pedidos-whatsapp-almacen-operaciones',
    campaign: 'camp_whatsapp_to_warehouse',
  },
  landing: {
    slug: 'landing-page-b2b-tecnica-vs-web-corporativa',
    campaign: 'camp_b2b_landing_vs_corp',
  },
  excel: {
    slug: 'automatizacion-procesos-vs-excel-riesgo-operativo',
    campaign: 'camp_excel_vs_automation',
  },
  saas: {
    slug: 'software-a-medida-o-saas-como-decidir',
    campaign: 'pilot_saas_vs_custom',
  },
})

const BY_SLUG = new Map(
  Object.entries(SHORT_LINKS).map(([alias, entry]) => [entry.slug, { alias, ...entry }]),
)

export function resolveShortLink(rawCode) {
  if (!rawCode || typeof rawCode !== 'string') return null
  const normalized = rawCode.trim().toLowerCase().replace(/^\/+|\/+$/g, '')
  if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) return null

  if (Object.prototype.hasOwnProperty.call(SHORT_LINKS, normalized)) {
    return { alias: normalized, ...SHORT_LINKS[normalized] }
  }
  return BY_SLUG.get(normalized) || null
}

export function buildShortRedirectUrl(entry, { origin = DEFAULT_ORIGIN, searchParams = null } = {}) {
  const cleanOrigin = origin.replace(/\/+$/, '')
  const target = new URL(entry.pathname || `/blog/${entry.slug}/`, `${cleanOrigin}/`)
  target.searchParams.set('utm_source', entry.source || 'linkedin')
  target.searchParams.set('utm_medium', entry.medium || 'organic_social')
  target.searchParams.set('utm_campaign', entry.campaign)

  if (searchParams) {
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const val = searchParams.get(key)
      if (val && /^[a-zA-Z0-9._-]{1,80}$/.test(val)) {
        target.searchParams.set(key, val)
      }
    }
  }
  return target.toString()
}

export const questions = [
  { label: '¿Qué proceso genera más problemas?', options: ['Inventario y almacén', 'Pedidos, ventas y cotizaciones', 'Compras y aprobaciones', 'Cobranzas y pagos', 'Reportes y tareas repetitivas'] },
  { label: '¿Dónde se registra hoy la información?', options: ['Excel o Google Sheets', 'WhatsApp, correo o papel', 'Un sistema principal', 'Varios sistemas sin integrar'] },
  { label: '¿Cuántas operaciones se gestionan por semana?', options: ['Menos de 20', '20 a 100', '101 a 500', 'Más de 500'] },
  { label: '¿Cuándo es necesario mejorar el proceso?', options: ['Estamos explorando', 'En los próximos 3 meses', 'En las próximas semanas', 'Es un problema diario urgente'] },
  { label: '¿Cuántas personas intervienen?', options: ['1 a 3', '4 a 10', '11 a 30', 'Más de 30'] },
] as const

const processActions = [
  'Medir diferencias entre stock registrado y físico y definir cuándo se registra cada movimiento.',
  'Medir pedidos o cotizaciones sin seguimiento y definir estados, responsables y fechas.',
  'Mapear quién solicita, aprueba y recibe; medir el tiempo de espera entre etapas.',
  'Conciliar vencimientos, pagos y saldos pendientes con una referencia única por operación.',
  'Registrar horas de trabajo manual, frecuencia y errores antes de automatizar.',
]

export function getDiagnostic(answers: readonly number[]) {
  if (answers.length !== questions.length || !questions.every((q, i) => Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < q.options.length)) return null
  const [process, data, volume, urgency, team] = answers
  const coordination = volume >= 2 || team >= 2
  const direction = data === 3 ? 'Integrar datos y eliminar registros duplicados' : data === 2 ? 'Optimizar el flujo dentro del sistema actual' : 'Centralizar el registro y estandarizar el proceso'
  const priority = urgency >= 2 ? 'Priorizar una revisión del proceso esta semana.' : 'Levantar una línea base antes de decidir una inversión.'
  const next = coordination ? 'Incluir responsables, permisos y trazabilidad en el alcance inicial.' : 'Probar el cambio en un flujo acotado antes de ampliarlo.'
  const action = processActions[process]
  const summary = ['Microdiagnóstico operativo', ...questions.map((q, i) => `${q.label} ${q.options[answers[i]]}`), `Orientación: ${direction}. ${action} ${priority} ${next}`].join('\n')
  return { direction, action, priority, next, summary }
}

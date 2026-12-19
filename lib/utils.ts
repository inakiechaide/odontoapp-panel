import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import type { AppointmentStatus } from '@/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: string | Date, fmt = 'dd/MM/yyyy') {
  const d = typeof date === 'string' ? parseISO(date) : date
  return format(d, fmt, { locale: es })
}

export function formatDateTime(date: string | Date) {
  return formatDate(date, "dd/MM/yyyy 'a las' HH:mm")
}

export function formatTime(date: string | Date) {
  return formatDate(date, 'HH:mm')
}

// Recorrido del turno: Pendiente → Confirmado → En sala de espera → En atención → Atendido
// Salidas: Ausente / Canceló / Reprogramado. ASISTIO, LLEGO_TARDE y AUSENTE_CON_AVISO
// son estados viejos que se siguen mostrando en turnos históricos.
export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADO: 'Confirmado',
  EN_SALA: 'En sala de espera',
  EN_CURSO: 'En atención',
  COMPLETADO: 'Atendido',
  CANCELADO: 'Canceló',
  AUSENTE: 'Ausente',
  REPROGRAMADO: 'Reprogramado',
  ASISTIO: 'Atendido',
  LLEGO_TARDE: 'Atendido (llegó tarde)',
  AUSENTE_CON_AVISO: 'Ausente (avisó)',
}

export const STATUS_COLORS: Record<AppointmentStatus, string> = {
  PENDIENTE: 'bg-amber-100 text-amber-900 border-amber-300',
  CONFIRMADO: 'bg-green-100 text-green-900 border-green-400',
  EN_SALA: 'bg-violet-100 text-violet-900 border-violet-400',
  EN_CURSO: 'bg-blue-100 text-blue-900 border-blue-400',
  COMPLETADO: 'bg-slate-200 text-slate-800 border-slate-400',
  CANCELADO: 'bg-red-100 text-red-900 border-red-400',
  AUSENTE: 'bg-red-200 text-red-900 border-red-500',
  REPROGRAMADO: 'bg-gray-100 text-gray-600 border-gray-300',
  ASISTIO: 'bg-slate-200 text-slate-800 border-slate-400',
  LLEGO_TARDE: 'bg-slate-200 text-slate-800 border-slate-400',
  AUSENTE_CON_AVISO: 'bg-rose-100 text-rose-900 border-rose-300',
}

// Estados que se muestran en la referencia de colores de la agenda
export const LEGEND_STATUSES: AppointmentStatus[] = [
  'PENDIENTE', 'CONFIRMADO', 'EN_SALA', 'EN_CURSO', 'COMPLETADO', 'AUSENTE', 'CANCELADO',
]

export const ATTENDED_STATUSES: AppointmentStatus[] = ['COMPLETADO', 'ASISTIO', 'LLEGO_TARDE']
export const FREE_STATUSES: AppointmentStatus[] = ['CANCELADO', 'AUSENTE', 'AUSENTE_CON_AVISO', 'REPROGRAMADO']

export const MEDIOS_PAGO: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  DEBITO: 'Débito',
  CREDITO: 'Crédito',
  MERCADOPAGO: 'Mercado Pago',
  OBRA_SOCIAL: 'Obra social',
  OTRO: 'Otro',
}

export const TIPOS_MOVIMIENTO: Record<string, string> = {
  CARGO: 'Cargo',
  PAGO: 'Pago',
  SENA: 'Seña',
  COSEGURO: 'Coseguro',
}

export function money(n: number | string | null | undefined) {
  const v = Number(n ?? 0)
  return v.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 })
}

export function edad(fechaNacimiento?: string | null): number | null {
  if (!fechaNacimiento) return null
  const [y, m, d] = fechaNacimiento.slice(0, 10).split('-').map(Number)
  if (!y) return null
  const hoy = new Date()
  let e = hoy.getFullYear() - y
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) e--
  return e >= 0 && e < 130 ? e : null
}

// "YYYY-MM-DD" local (sin corrimiento por UTC)
export function ymd(d: Date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Normaliza un celular argentino al formato de WhatsApp (+549 + característica + número).
// Mismo criterio que el backend. Devuelve null si no se puede interpretar.
export function normalizeArPhone(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = String(raw).trim()
  let d = trimmed.replace(/\D/g, '')
  if (!d) return null
  if (d.startsWith('00')) d = d.slice(2)
  const hadPlus = trimmed.startsWith('+') || trimmed.startsWith('00')
  if (hadPlus && !d.startsWith('54')) return d.length >= 8 && d.length <= 15 ? `+${d}` : null
  let rest = d
  if (rest.startsWith('54') && rest.length >= 12) {
    rest = rest.slice(2)
    if (rest.startsWith('9')) rest = rest.slice(1)
  }
  if (rest.startsWith('0')) rest = rest.slice(1)
  if (rest.length === 12) {
    for (const areaLen of [2, 3, 4]) {
      if (rest.slice(areaLen, areaLen + 2) === '15') {
        const cand = rest.slice(0, areaLen) + rest.slice(areaLen + 2)
        if (cand.length === 10) { rest = cand; break }
      }
    }
  }
  if (rest.length !== 10) return null
  return `+549${rest}`
}

export function waLink(phone?: string | null, text?: string) {
  const n = normalizeArPhone(phone)
  if (!n) return null
  return `https://wa.me/${n.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

export const INSURANCE_LABELS: Record<string, string> = {
  IOMA: 'IOMA', PAMI: 'PAMI', OSDE: 'OSDE',
  SWISS_MEDICAL: 'Swiss Medical', GALENO: 'Galeno',
  OSPEDYC: 'OSPEDYC', IOSFA: 'IOSFA', MEDICUS: 'Medicus',
  SANCOR: 'Sancor Salud', OMINT: 'Omint', ACCORD: 'Accord Salud',
  DASPU: 'DASPU', UNION_PERSONAL: 'Unión Personal',
  JERARCAS: 'Jerarcas', OSECAC: 'OSECAC', PARTICULAR: 'Particular',
}

export function validateCuil(cuil: string): boolean {
  const clean = cuil.replace(/[-\s]/g, '')
  if (!/^\d{11}$/.test(clean)) return false
  const mult = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const sum = mult.reduce((acc, m, i) => acc + m * parseInt(clean[i]), 0)
  const rem = sum % 11
  const check = rem === 0 ? 0 : rem === 1 ? 9 : 11 - rem
  return check === parseInt(clean[10])
}

// Abre WhatsApp después de una llamada al servidor sin que el navegador lo bloquee como ventana emergente
export async function abrirWhatsApp(getUrl: () => Promise<string | null>) {
  const w = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null
  try {
    const url = await getUrl()
    if (url && w) w.location.href = url
    else w?.close()
    return url
  } catch (e) {
    w?.close()
    throw e
  }
}

// Imprime un documento de texto simple (indicaciones, certificado, derivación, consentimiento)
export function imprimirTexto(titulo: string, texto: string, encabezado?: { nombre?: string | null; direccion?: string | null; telefono?: string | null }) {
  const w = window.open('', '_blank')
  if (!w) return
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:720px;margin:32px auto;padding:0 24px;font-size:14px;line-height:1.55}
header{border-bottom:1px solid #ccc;padding-bottom:10px;margin-bottom:18px}header b{font-size:17px}header div{color:#555;font-size:12px}
h1{font-size:18px;margin:0 0 14px}.t{white-space:pre-wrap}@media print{body{margin:0}}</style></head><body>
<header><b>${esc(encabezado?.nombre || 'Consultorio odontológico')}</b><div>${esc([encabezado?.direccion, encabezado?.telefono].filter(Boolean).join(' · '))}</div></header>
<h1>${esc(titulo)}</h1><div class="t">${esc(texto)}</div>
<script>window.onload=function(){window.print()}</script></body></html>`)
  w.document.close()
}

// "lunes 21 de diciembre, 10:30" en hora argentina (páginas públicas y avisos)
export function fechaLargaAR(iso: string | Date, corta = false) {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', weekday: corta ? 'short' : 'long', day: 'numeric', month: corta ? 'short' : 'long',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso))
}

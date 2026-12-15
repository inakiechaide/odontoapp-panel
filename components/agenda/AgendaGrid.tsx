'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { format, isToday, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Plus, Lock } from 'lucide-react'
import { cn, formatTime, STATUS_COLORS, FREE_STATUSES, ATTENDED_STATUSES } from '@/lib/utils'
import { useAgenda } from '@/hooks/useAppointments'
import type { AppointmentStatus } from '@/types'

export const HOUR_HEIGHT = 64 // px por hora
const HEADER_HEIGHT = 64
const HEADER_HEIGHT_COMPACT = 44

export type Turno = {
  id: string
  start: string
  end: string
  patientNombre: string
  status: AppointmentStatus
  duracionMin?: number
}

export type Bloqueo = { id: string; start: string; end: string; motivo: string | null }

export interface AgendaColumn {
  key: string
  date: Date
  dentistId: string
  title: string
  subtitle?: string
  color?: string | null
  agenda?: any // si viene precargada (vista "Todos"), no se vuelve a pedir
}

export interface SlotTarget {
  date: Date
  hour: number
  minute: number
  dentistId: string
}

interface AgendaGridProps {
  columns: AgendaColumn[]
  startHour: number
  endHour: number
  granularity: 15 | 30
  hideEmptyWeekends?: boolean
  compact?: boolean // celular: la semana entera entra en el ancho de la pantalla
  onSlotClick: (t: SlotTarget) => void
  onAppointmentClick: (id: string) => void
  onDropAppointment: (apptId: string, t: SlotTarget) => void
  onBlockClick: (b: Bloqueo, dentistId: string) => void
}

function minsFromStart(iso: string, startHour: number): number {
  const d = parseISO(iso)
  return (d.getHours() - startHour) * 60 + d.getMinutes()
}

// Reparte en columnas los turnos superpuestos (sobreturnos) para que se vean todos
function layout(turnos: Turno[], startHour: number) {
  const evs = turnos
    .map((t) => ({ ...t, s: minsFromStart(t.start, startHour), e: minsFromStart(t.end, startHour) }))
    .sort((a, b) => a.s - b.s || a.e - b.e)
  const out: (Turno & { s: number; e: number; col: number; cols: number })[] = []
  let cluster: any[] = []
  let clusterEnd = -Infinity
  const flush = () => {
    if (!cluster.length) return
    const columns: any[][] = []
    for (const ev of cluster) {
      let placed = false
      for (let c = 0; c < columns.length; c++) {
        if (columns[c][columns[c].length - 1].e <= ev.s) { columns[c].push(ev); ev.col = c; placed = true; break }
      }
      if (!placed) { ev.col = columns.length; columns.push([ev]) }
    }
    for (const ev of cluster) out.push({ ...ev, cols: columns.length })
    cluster = []
    clusterEnd = -Infinity
  }
  for (const ev of evs) {
    if (cluster.length && ev.s >= clusterEnd) flush()
    cluster.push(ev)
    clusterEnd = Math.max(clusterEnd, ev.e)
  }
  flush()
  return out
}

function useNowMinutes() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

function Column({
  col, hours, startHour, granularity, hideEmptyWeekends, compact, onSlotClick, onAppointmentClick, onDropAppointment, onBlockClick,
}: {
  col: AgendaColumn
  hours: number[]
  startHour: number
  granularity: 15 | 30
  hideEmptyWeekends?: boolean
  compact?: boolean
} & Omit<AgendaGridProps, 'columns' | 'startHour' | 'endHour' | 'granularity' | 'hideEmptyWeekends' | 'compact'>) {
  const fetched = useAgenda(col.agenda ? '' : col.dentistId, col.date)
  const agenda = col.agenda ?? fetched.data
  const isLoading = !col.agenda && fetched.isLoading
  const [dragOver, setDragOver] = useState<string | null>(null)
  const now = useNowMinutes()

  const isWeekend = col.date.getDay() === 0 || col.date.getDay() === 6
  if (hideEmptyWeekends && isWeekend) {
    if (isLoading) return null
    const trabaja = agenda?.esDiaLaboral || (agenda?.turnosExistentes?.length ?? 0) > 0
    if (!trabaja) return null
  }

  const turnos: Turno[] = agenda?.turnosExistentes ?? []
  const bloqueos: Bloqueo[] = agenda?.bloqueos ?? []
  const laid = layout(turnos, startHour)
  const gridHeight = hours.length * HOUR_HEIGHT
  const subPerHour = 60 / granularity
  const subHeight = HOUR_HEIGHT / subPerHour
  const today = isToday(col.date)
  const nowTop = ((now.getHours() - startHour) * 60 + now.getMinutes()) / 60 * HOUR_HEIGHT

  // Franja fuera del horario de atención (sombreada)
  const toMin = (hhmm?: string | null) => {
    if (!hhmm) return null
    const [h, m] = hhmm.split(':').map(Number)
    return (h - startHour) * 60 + (m || 0)
  }
  const workIni = toMin(agenda?.horaInicio)
  const workFin = toMin(agenda?.horaFin)

  const target = (hour: number, sub: number): SlotTarget => ({
    date: col.date, hour, minute: sub * granularity, dentistId: col.dentistId,
  })

  return (
    <div className={cn('flex-1 border-r border-gray-300 last:border-r-0', compact ? 'min-w-0' : 'min-w-[120px]', today && 'bg-brand-50/40')}>
      <div
        className={cn('text-center border-b border-gray-300 sticky top-0 bg-white z-20 flex flex-col items-center justify-center', compact ? 'px-0.5' : 'px-2', today && 'bg-brand-50')}
        style={{ height: compact ? HEADER_HEIGHT_COMPACT : HEADER_HEIGHT }}
      >
        {col.color && <span className="w-2 h-2 rounded-full mb-0.5" style={{ background: col.color }} />}
        <p className={cn('uppercase font-medium truncate max-w-full', compact ? 'text-[10px] leading-tight' : 'text-xs', today ? 'text-brand-700' : 'text-gray-500')}>
          {col.title}
        </p>
        {col.subtitle && <p className={cn('font-bold leading-tight truncate max-w-full', compact ? 'text-sm' : 'text-base', today ? 'text-brand-600' : 'text-gray-900')}>{col.subtitle}</p>}
        {agenda?.esFeriado && !compact && <span className="text-[10px] text-red-600 leading-none truncate max-w-full">{agenda.nombreFeriado}</span>}
        {agenda?.esFeriado && compact && <span className="w-1.5 h-1.5 rounded-full bg-red-500" title={agenda.nombreFeriado ?? 'Feriado'} />}
      </div>

      <div className="relative" style={{ height: gridHeight }}>
        {/* Fuera de horario */}
        {agenda && !agenda.esFeriado && workIni == null && (
          <div className="absolute inset-0 bg-gray-100/70 pointer-events-none" />
        )}
        {workIni != null && workIni > 0 && (
          <div className="absolute left-0 right-0 top-0 bg-gray-100/70 pointer-events-none" style={{ height: workIni / 60 * HOUR_HEIGHT }} />
        )}
        {workFin != null && workFin < hours.length * 60 && (
          <div className="absolute left-0 right-0 bg-gray-100/70 pointer-events-none" style={{ top: workFin / 60 * HOUR_HEIGHT, bottom: 0 }} />
        )}
        {agenda?.esFeriado && <div className="absolute inset-0 bg-red-50/60 pointer-events-none" />}

        {/* Celdas clickeables / destino de arrastre */}
        {hours.map((hour, i) =>
          Array.from({ length: subPerHour }, (_, sub) => {
            const key = `${hour}-${sub}`
            return (
              <div
                key={key}
                className={cn(
                  'absolute left-0 right-0 group cursor-pointer hover:bg-brand-50/70',
                  sub === subPerHour - 1 ? 'border-b border-gray-200' : 'border-b border-dashed border-gray-100',
                  dragOver === key && 'bg-brand-100',
                )}
                style={{ top: i * HOUR_HEIGHT + sub * subHeight, height: subHeight }}
                onClick={() => !agenda?.esFeriado && onSlotClick(target(hour, sub))}
                onDragOver={(e) => { e.preventDefault(); setDragOver(key) }}
                onDragLeave={() => setDragOver((k) => (k === key ? null : k))}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(null)
                  const id = e.dataTransfer.getData('text/appointment-id')
                  if (id) onDropAppointment(id, target(hour, sub))
                }}
              >
                {!compact && (
                  <div className="opacity-0 group-hover:opacity-100 flex items-center justify-center h-full gap-1 text-[10px] text-gray-400">
                    <Plus className="w-3 h-3" />
                    {String(hour).padStart(2, '0')}:{String(sub * granularity).padStart(2, '0')}
                  </div>
                )}
              </div>
            )
          }),
        )}

        {/* Bloqueos */}
        {bloqueos.map((b) => {
          const s = Math.max(0, minsFromStart(b.start, startHour))
          const e = Math.min(hours.length * 60, minsFromStart(b.end, startHour))
          if (e <= 0 || s >= hours.length * 60) return null
          return (
            <button
              key={b.id}
              type="button"
              onClick={(ev) => { ev.stopPropagation(); onBlockClick(b, col.dentistId) }}
              className="absolute left-0.5 right-0.5 rounded border border-gray-300 text-[11px] text-gray-600 flex items-start gap-1 px-1.5 py-0.5 overflow-hidden z-10"
              style={{
                top: s / 60 * HOUR_HEIGHT,
                height: Math.max(14, (e - s) / 60 * HOUR_HEIGHT - 1),
                background: 'repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6 6px,#e5e7eb 6px,#e5e7eb 12px)',
              }}
              title={`Bloqueado${b.motivo ? `: ${b.motivo}` : ''} · tocá para quitarlo`}
            >
              <Lock className="w-3 h-3 flex-shrink-0 mt-0.5" />
              {!compact && <span className="truncate">{b.motivo || 'Bloqueado'}</span>}
            </button>
          )
        })}

        {/* Turnos (sin agregar información: nombre y hora) */}
        {laid.map((t) => {
          const top = Math.max(0, t.s) / 60 * HOUR_HEIGHT
          const height = Math.max(16, (t.e - t.s) / 60 * HOUR_HEIGHT - 2)
          const widthPct = 100 / t.cols
          const bajo = height < 34
          // En celular: nombre de pila; si comparte lugar con un sobreturno, solo iniciales
          const iniciales = t.patientNombre.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
          const nombre = compact ? (t.cols > 1 ? iniciales : t.patientNombre.split(' ')[0]) : t.patientNombre
          const movible = !FREE_STATUSES.includes(t.status) && !ATTENDED_STATUSES.includes(t.status) && t.status !== 'EN_CURSO'
          return (
            <div
              key={t.id}
              draggable={movible}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/appointment-id', t.id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onClick={(e) => { e.stopPropagation(); onAppointmentClick(t.id) }}
              className={cn(
                'absolute rounded border shadow-sm transition-all overflow-hidden leading-tight z-10',
                compact ? 'px-0.5 py-0 text-[10px]' : 'px-1.5 py-0.5 text-xs',
                movible ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                'hover:brightness-95 hover:shadow-md hover:ring-2 hover:ring-brand-500 hover:z-30',
                STATUS_COLORS[t.status],
              )}
              style={{ top, height, left: `calc(${t.col * widthPct}% + ${compact ? 1 : 2}px)`, width: `calc(${widthPct}% - ${compact ? 2 : 4}px)` }}
              title={`${t.patientNombre} · ${formatTime(t.start)}–${formatTime(t.end)}${movible ? ' · arrastrá para reprogramar' : ''}`}
            >
              <p className="font-semibold truncate">{nombre}</p>
              {!bajo && !compact && <p className="opacity-80">{formatTime(t.start)}</p>}
            </div>
          )
        })}

        {/* Línea de la hora actual */}
        {today && nowTop >= 0 && nowTop <= gridHeight && (
          <div className="absolute left-0 right-0 z-30 pointer-events-none" style={{ top: nowTop }}>
            <div className="h-0.5 bg-red-500" />
            <div className="absolute -left-1 -top-1 w-2.5 h-2.5 rounded-full bg-red-500" />
          </div>
        )}
      </div>
    </div>
  )
}

export function AgendaGrid(props: AgendaGridProps) {
  const { columns, startHour, endHour, compact } = props
  const hours = useMemo(
    () => Array.from({ length: Math.max(1, endHour - startHour) }, (_, i) => i + startHour),
    [startHour, endHour],
  )
  const scrollRef = useRef<HTMLDivElement>(null)

  // Al abrir, mostrar desde una hora antes de la actual (si está dentro del horario)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const h = new Date().getHours()
    const target = h > startHour && h < endHour ? (h - startHour - 1) * HOUR_HEIGHT : 0
    el.scrollTop = Math.max(0, target)
  }, [startHour, endHour])

  const headerH = compact ? HEADER_HEIGHT_COMPACT : HEADER_HEIGHT
  return (
    // items-start: cada columna mide lo que su contenido (si no, se estira solo al alto
    // visible y las líneas verticales se cortan al hacer scroll)
    <div ref={scrollRef} className={cn('flex items-start overscroll-contain', compact ? 'overflow-y-auto overflow-x-hidden' : 'overflow-auto')}
      style={{ maxHeight: 'var(--agenda-h, 70vh)' }}>
      <div className={cn('flex-shrink-0 border-r border-gray-300 sticky left-0 bg-white z-30', compact ? 'w-8' : 'w-14')}>
        <div style={{ height: headerH }} className="border-b border-gray-300 sticky top-0 bg-white" />
        {hours.map((hour) => (
          <div key={hour} style={{ height: HOUR_HEIGHT }} className={cn('border-b border-gray-200 flex items-start justify-end pt-1', compact ? 'pr-1' : 'pr-2')}>
            <span className={cn('text-gray-600 font-medium', compact ? 'text-[10px]' : 'text-xs')}>{compact ? hour : `${hour}:00`}</span>
          </div>
        ))}
      </div>
      {columns.map((col) => (
        <Column key={col.key} col={col} hours={hours} {...props} />
      ))}
    </div>
  )
}

export function dayTitle(d: Date) {
  return { title: format(d, 'EEE', { locale: es }), subtitle: format(d, 'd') }
}

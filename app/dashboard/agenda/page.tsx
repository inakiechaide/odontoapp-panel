'use client'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, addWeeks, eachDayOfInterval, endOfWeek, format, startOfWeek, subDays, subWeeks } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus, Lock } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useUIStore } from '@/stores/ui.store'
import { cn, LEGEND_STATUSES, STATUS_COLORS, STATUS_LABELS, ymd } from '@/lib/utils'
import { useDentists, dentistName, type DentistItem } from '@/hooks/useCatalog'
import { AgendaGrid, dayTitle, type AgendaColumn, type SlotTarget, type Bloqueo } from '@/components/agenda/AgendaGrid'

const ALL = 'ALL'
const GRAN_KEY = 'odontoapp_agenda_granularidad'
const DEFAULT_START = 8
const DEFAULT_END = 20

function timeToMinutes(t: any): number | null {
  if (!t) return null
  const s = String(t)
  if (s.includes('T')) { const d = new Date(s); return d.getUTCHours() * 60 + d.getUTCMinutes() }
  const [h, m] = s.split(':').map(Number)
  return Number.isNaN(h) ? null : h * 60 + (m || 0)
}

function rangeFrom(dentists: DentistItem[]): { startHour: number; endHour: number } {
  let minS = Infinity, maxE = -Infinity
  for (const d of dentists) for (const s of d.schedules ?? []) {
    const a = timeToMinutes(s.horaInicio), b = timeToMinutes(s.horaFin)
    if (a != null) minS = Math.min(minS, a)
    if (b != null) maxE = Math.max(maxE, b)
  }
  if (!isFinite(minS) || !isFinite(maxE)) return { startHour: DEFAULT_START, endHour: DEFAULT_END }
  const startHour = Math.max(0, Math.floor(minS / 60))
  const endHour = Math.min(24, Math.ceil(maxE / 60))
  return { startHour, endHour: Math.max(endHour, startHour + 1) }
}

import { MiniCalendario, ListaEspera } from '@/components/agenda/PanelAgenda'
import { PedidosOnline } from '@/components/agenda/PedidosOnline'

export default function AgendaPage() {
  const qc = useQueryClient()
  const { selectedDentistId, setSelectedDentistId, agendaView, setAgendaView, agendaDate: rawDate, setAgendaDate, openModal, user } = useUIStore()
  const agendaDate = rawDate ?? new Date()
  const { data: dentistsRaw } = useDentists()
  const dentists = useMemo(() => (dentistsRaw ?? []).filter((d) => d.user?.active !== false), [dentistsRaw])
  const [granularity, setGranularity] = useState<15 | 30>(30)
  const [isMobile, setIsMobile] = useState(false)
  const esDentista = user?.role === 'DENTIST'

  // Preferencia de grilla guardada + detección de celular
  useEffect(() => {
    try {
      const g = localStorage.getItem(GRAN_KEY)
      if (g === '15' || g === '30') setGranularity(Number(g) as 15 | 30)
    } catch { /* */ }
    const mq = window.matchMedia('(max-width: 767px)')
    const upd = () => setIsMobile(mq.matches)
    upd()
    mq.addEventListener('change', upd)
    return () => mq.removeEventListener('change', upd)
  }, [])

  // Por defecto se ve un solo profesional (el primero o el último elegido)
  useEffect(() => {
    if (!dentists.length) return
    const valido = selectedDentistId === ALL || dentists.some((d) => d.id === selectedDentistId)
    if (!selectedDentistId || !valido) setSelectedDentistId(dentists[0].id)
  }, [dentists, selectedDentistId, setSelectedDentistId])

  const todos = selectedDentistId === ALL
  const view: 'day' | 'week' = todos ? 'day' : agendaView
  const selected = dentists.find((d) => d.id === selectedDentistId)

  // Vista "Todos": una columna por profesional para el día elegido
  const dayStr = ymd(agendaDate)
  const { data: agendaAll } = useQuery({
    queryKey: ['agenda', 'all', dayStr],
    queryFn: async () => (await api.get('/appointments/agenda-all', { params: { date: dayStr } })).data as any[],
    enabled: todos,
    staleTime: 30_000,
  })

  // Vista semana: los 7 días en una sola consulta; además deja cargado cada día para la vista día
  const wsStr = ymd(startOfWeek(agendaDate, { weekStartsOn: 1 }))
  const pedirSemana = async (dentistId: string, desde: string) => {
    const r = (await api.get('/appointments/agenda-range', { params: { dentistId, desde, dias: 7 } })).data as any[]
    const base = new Date(`${desde}T12:00:00`)
    r.forEach((a, i) => qc.setQueryData(['agenda', dentistId, ymd(addDays(base, i))], a))
    return r
  }
  const semanaActiva = !todos && view === 'week' && !!selectedDentistId
  const { data: semana, isLoading: cargandoSemana } = useQuery({
    queryKey: ['agenda', 'range', selectedDentistId, wsStr],
    queryFn: () => pedirSemana(selectedDentistId!, wsStr),
    enabled: semanaActiva,
    staleTime: 30_000,
  })
  // Vista "Todos": deja listos el día anterior y el siguiente
  useEffect(() => {
    if (!todos) return
    const t = setTimeout(() => {
      for (const k of [-1, 1]) {
        const d = ymd(addDays(agendaDate, k))
        qc.prefetchQuery({ queryKey: ['agenda', 'all', d], queryFn: async () => (await api.get('/appointments/agenda-all', { params: { date: d } })).data, staleTime: 30_000 })
      }
    }, 800)
    return () => clearTimeout(t)
  }, [todos, dayStr]) // eslint-disable-line react-hooks/exhaustive-deps

  // Deja lista la semana siguiente y la anterior para que navegar sea instantáneo
  useEffect(() => {
    if (!selectedDentistId || todos) return
    const t = setTimeout(() => {
      for (const k of [-7, 7]) {
        const d = ymd(addDays(new Date(`${wsStr}T12:00:00`), k))
        qc.prefetchQuery({ queryKey: ['agenda', 'range', selectedDentistId, d], queryFn: () => pedirSemana(selectedDentistId!, d), staleTime: 30_000 })
      }
    }, 800)
    return () => clearTimeout(t)
  }, [selectedDentistId, wsStr, todos]) // eslint-disable-line react-hooks/exhaustive-deps

  const { startHour, endHour } = useMemo(
    () => rangeFrom(todos ? dentists : selected ? [selected] : []),
    [todos, dentists, selected],
  )

  const columns: AgendaColumn[] = useMemo(() => {
    if (todos) {
      return dentists.map((d) => ({
        key: `${d.id}-${dayStr}`,
        date: agendaDate,
        dentistId: d.id,
        title: dentistName(d),
        subtitle: d.especialidad ?? undefined,
        color: d.colorAgenda,
        agenda: agendaAll?.find((a) => a.dentistId === d.id) ?? { turnosExistentes: [], bloqueos: [] },
      }))
    }
    if (!selectedDentistId) return []
    if (view === 'day') {
      return [{ key: dayStr, date: agendaDate, dentistId: selectedDentistId, ...dayTitle(agendaDate) }]
    }
    const ws = startOfWeek(agendaDate, { weekStartsOn: 1 })
    return eachDayOfInterval({ start: ws, end: endOfWeek(agendaDate, { weekStartsOn: 1 }) }).map((d, i) => ({
      key: d.toISOString(), date: d, dentistId: selectedDentistId, ...dayTitle(d),
      agenda: semana?.[i], cargando: cargandoSemana,
    }))
  }, [todos, dentists, agendaAll, selectedDentistId, view, agendaDate, dayStr, semana, cargandoSemana])

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['agenda'] })
    qc.invalidateQueries({ queryKey: ['appointments'] })
    qc.invalidateQueries({ queryKey: ['slots'] })
  }

  const onSlotClick = (t: SlotTarget) => {
    const dt = new Date(t.date)
    dt.setHours(t.hour, t.minute, 0, 0)
    openModal('new-appointment', { prefillDate: dt.toISOString(), prefillDentistId: t.dentistId })
  }

  async function reprogramar(apptId: string, t: SlotTarget, sobreturno = false): Promise<void> {
    const dt = new Date(t.date)
    dt.setHours(t.hour, t.minute, 0, 0)
    try {
      await api.post(`/appointments/${apptId}/reschedule`, { fechaHora: dt.toISOString(), dentistId: t.dentistId, sobreturno })
      toast.success(`Turno reprogramado al ${format(dt, "EEEE d/MM 'a las' HH:mm", { locale: es })}`)
      refrescar()
    } catch (e: any) {
      const status = e?.response?.status
      const msg = e?.response?.data?.message
      if (status === 409 && !sobreturno && !String(msg ?? '').includes('bloqueado')) {
        if (await confirmar({ titulo: 'Ese horario ya tiene un turno', mensaje: '¿Querés darlo igual como sobreturno?', aceptar: 'Dar sobreturno' })) return reprogramar(apptId, t, true)
        return
      }
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo reprogramar')
    }
  }

  const onDropAppointment = async (apptId: string, t: SlotTarget) => {
    const dt = new Date(t.date)
    dt.setHours(t.hour, t.minute, 0, 0)
    const quien = dentists.find((d) => d.id === t.dentistId)
    const cambia = todos && quien ? ` con ${dentistName(quien)}` : ''
    if (await confirmar({ titulo: 'Reprogramar turno', mensaje: `¿Pasarlo al ${format(dt, "EEEE d/MM 'a las' HH:mm", { locale: es })}${cambia}?`, aceptar: 'Reprogramar' })) {
      reprogramar(apptId, t)
    }
  }

  const onResizeAppointment = async (apptId: string, duracionMin: number) => {
    try {
      await api.put(`/appointments/${apptId}`, { duracionMin })
      toast.success(`Duración: ${duracionMin} min`)
      refrescar()
    } catch (e: any) {
      const msg = e?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo cambiar la duración (¿se pisa con otro turno?)')
      refrescar()
    }
  }

  const onBlockClick = async (b: Bloqueo) => {
    if (!(await confirmar({ titulo: 'Quitar bloqueo', mensaje: `¿Quitar el bloqueo${b.motivo ? ` "${b.motivo}"` : ''}? El horario vuelve a quedar libre.`, aceptar: 'Quitar' }))) return
    try {
      await api.delete(`/schedule-blocks/${b.id}`)
      toast.success('Bloqueo quitado')
      refrescar()
    } catch {
      toast.error('No se pudo quitar el bloqueo')
    }
  }

  const mover = (dir: 1 | -1) => {
    if (view === 'week') setAgendaDate(dir === 1 ? addWeeks(agendaDate, 1) : subWeeks(agendaDate, 1))
    else setAgendaDate(dir === 1 ? addDays(agendaDate, 1) : subDays(agendaDate, 1))
  }

  const ws = startOfWeek(agendaDate, { weekStartsOn: 1 })
  const we = endOfWeek(agendaDate, { weekStartsOn: 1 })
  const rango = view === 'week'
    ? isMobile
      ? `${format(ws, 'd', { locale: es })}–${format(we, "d MMM", { locale: es })}`
      : `${format(ws, "d 'de' MMM", { locale: es })} – ${format(we, "d 'de' MMM yyyy", { locale: es })}`
    : isMobile
      ? format(agendaDate, "EEE d MMM", { locale: es })
      : format(agendaDate, "EEEE d 'de' MMMM yyyy", { locale: es })
  const compact = isMobile && columns.length > 1

  const seg = (activo: boolean) => cn('px-3 py-1.5 text-xs font-medium rounded-md transition-colors', activo ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')

  return (
    <div
      className="space-y-3"
      style={{ ['--agenda-h' as any]: isMobile ? 'calc(100dvh - 228px)' : 'calc(100dvh - 262px)' }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 mr-auto">Agenda</h1>
        {!esDentista && dentists.length > 0 && (
          <select
            value={selectedDentistId ?? ''}
            onChange={(e) => setSelectedDentistId(e.target.value)}
            className="order-3 sm:order-none w-full sm:w-auto min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            aria-label="Profesional"
          >
            {dentists.map((d) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
            {dentists.length > 1 && <option value={ALL}>Todos los profesionales</option>}
          </select>
        )}
        <div className="flex bg-gray-100 rounded-lg p-0.5" role="group" aria-label="Vista">
          <button onClick={() => setAgendaView('day')} className={seg(view === 'day')}>Día</button>
          <button onClick={() => setAgendaView('week')} disabled={todos} className={cn(seg(view === 'week'), todos && 'opacity-40 cursor-not-allowed')}
            title={todos ? 'Con todos los profesionales se ve un día a la vez' : undefined}>Semana</button>
        </div>
        <div className="hidden sm:flex bg-gray-100 rounded-lg p-0.5" role="group" aria-label="Grilla">
          {[15, 30].map((g) => (
            <button key={g} onClick={() => { setGranularity(g as 15 | 30); try { localStorage.setItem(GRAN_KEY, String(g)) } catch { /* */ } }}
              className={seg(granularity === g)}>{g} min</button>
          ))}
        </div>
      </div>

      <PedidosOnline />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_272px] lg:gap-3 lg:items-start space-y-3 lg:space-y-0">
      <div className="bg-white rounded-xl border border-gray-300 overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-2 px-2 sm:px-3 py-2 border-b border-gray-200">
          <div className="flex items-center gap-0.5 sm:gap-2 min-w-0">
            <button onClick={() => mover(-1)} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Anterior"><ChevronLeft className="w-5 h-5 text-gray-700" /></button>
            <h2 className="text-xs sm:text-sm font-semibold text-gray-900 capitalize whitespace-nowrap">{rango}</h2>
            <button onClick={() => mover(1)} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Siguiente"><ChevronRight className="w-5 h-5 text-gray-700" /></button>
            <button onClick={() => setAgendaDate(new Date())} className="px-2.5 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded-full">Hoy</button>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              onClick={() => openModal('new-block', { dentistId: todos ? undefined : selectedDentistId, date: dayStr })}
              className="flex items-center gap-1.5 p-2 sm:px-3 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50"
              aria-label="Bloquear horario" title="Bloquear horario"
            >
              <Lock className="w-4 h-4" /> <span className="hidden lg:inline">Bloquear horario</span>
            </button>
            <button
              onClick={() => openModal('new-appointment', { prefillDentistId: todos ? undefined : selectedDentistId })}
              className="flex items-center gap-1.5 p-2 sm:px-4 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
              aria-label="Nuevo turno"
            >
              <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Nuevo turno</span>
            </button>
          </div>
        </div>

        {columns.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-400">Cargá un odontólogo para empezar a dar turnos.</p>
        ) : (
          <AgendaGrid
            columns={columns}
            startHour={startHour}
            endHour={endHour}
            granularity={isMobile ? 30 : granularity}
            hideEmptyWeekends={view === 'week'}
            compact={compact}
            onSlotClick={onSlotClick}
            onAppointmentClick={(id) => openModal('appointment-detail', { appointmentId: id })}
            onDropAppointment={onDropAppointment}
            onBlockClick={onBlockClick}
            onResizeAppointment={isMobile ? undefined : onResizeAppointment}
          />
        )}

        {/* Referencia de colores */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 border-t border-gray-200 text-[11px] sm:text-xs text-gray-600">
          {LEGEND_STATUSES.map((s) => (
            <span key={s} className="flex items-center gap-1 whitespace-nowrap">
              <span className={cn('w-2.5 h-2.5 rounded-sm border', STATUS_COLORS[s])} /> {STATUS_LABELS[s]}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm border border-gray-300" style={{ background: 'repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6 2px,#d1d5db 2px,#d1d5db 4px)' }} /> Bloqueado
          </span>
          <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-red-500" /> Ahora</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-50 border-l-2 border-emerald-300" /> Libre</span>
          {!isMobile && <span className="text-gray-400">· Arrastrá un turno para reprogramarlo o su borde inferior para cambiar la duración</span>}
        </div>
      </div>
      <aside className="space-y-3">
        <div className="hidden lg:block"><MiniCalendario fecha={agendaDate} onChange={setAgendaDate} /></div>
        <ListaEspera />
      </aside>
      </div>
    </div>
  )
}

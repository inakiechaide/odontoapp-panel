'use client'

// Días y horarios de atención de un profesional. Cada día puede tener más de una franja,
// cada una en un consultorio (ej: mañana en Berisso, tarde en La Plata).
import { useQuery } from '@tanstack/react-query'
import { Plus, X, MapPin } from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'
import { TimeInput } from '@/components/ui/DateTime'

export interface Franja { diaSemana: number; horaInicio: string; horaFin: string; duracionSlotMin: number; sedeId: string | null }
export interface Sede { id: string; nombre: string; direccion: string | null; localidad: string | null }

const DIAS = [
  { d: 1, l: 'Lunes' }, { d: 2, l: 'Martes' }, { d: 3, l: 'Miércoles' }, { d: 4, l: 'Jueves' },
  { d: 5, l: 'Viernes' }, { d: 6, l: 'Sábado' }, { d: 0, l: 'Domingo' },
]
const DURACIONES = [5, 10, 15, 20, 30, 40, 45, 60]

export const hhmm = (v: any) => { const m = String(v ?? '').match(/(\d{2}):(\d{2})/); return m ? `${m[1]}:${m[2]}` : '' }

export function useSedes() {
  return useQuery<Sede[]>({ queryKey: ['sedes'], queryFn: async () => (await api.get('/sedes')).data, staleTime: 60_000 })
}

// Controla que no haya franjas que se pisen el mismo día
export function errorFranjas(f: Franja[]): string | null {
  for (const x of f) if (!x.horaInicio || !x.horaFin || x.horaFin <= x.horaInicio) return `${DIAS.find((d) => d.d === x.diaSemana)?.l}: la hora de fin tiene que ser mayor a la de inicio`
  for (const { d, l } of DIAS) {
    const o = f.filter((x) => x.diaSemana === d).sort((a, b) => a.horaInicio.localeCompare(b.horaInicio))
    for (let i = 1; i < o.length; i++) if (o[i].horaInicio < o[i - 1].horaFin) return `${l}: hay dos horarios que se pisan (no puede estar en dos lugares a la vez)`
  }
  return null
}

export function FranjasEditor({ value, onChange, disabled }: { value: Franja[]; onChange: (f: Franja[]) => void; disabled?: boolean }) {
  const { data: sedes } = useSedes()
  const haySedes = (sedes?.length ?? 0) > 0
  const input = 'px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  const delDia = (d: number) => value.map((f, i) => ({ f, i })).filter((x) => x.f.diaSemana === d)
  const cambiar = (i: number, p: Partial<Franja>) => onChange(value.map((f, k) => (k === i ? { ...f, ...p } : f)))
  const quitar = (i: number) => onChange(value.filter((_, k) => k !== i))
  const agregar = (d: number) => {
    const prev = delDia(d).map((x) => x.f)
    const ultima = prev[prev.length - 1]
    const nueva: Franja = ultima
      ? { diaSemana: d, horaInicio: ultima.horaFin < '15:00' ? '15:00' : ultima.horaFin, horaFin: '19:00', duracionSlotMin: ultima.duracionSlotMin, sedeId: sedes?.find((s) => s.id !== ultima.sedeId)?.id ?? ultima.sedeId }
      : { diaSemana: d, horaInicio: '09:00', horaFin: '18:00', duracionSlotMin: 30, sedeId: sedes?.[0]?.id ?? null }
    onChange([...value, nueva])
  }

  return (
    <div className="space-y-2">
      {DIAS.map(({ d, l }) => {
        const items = delDia(d)
        const activo = items.length > 0
        return (
          <div key={d} className={cn('p-2.5 rounded-lg border', activo ? 'border-brand-200 bg-brand-50/40' : 'border-gray-100')}>
            <div className="flex items-center gap-3">
              <button type="button" disabled={disabled} onClick={() => (activo ? onChange(value.filter((f) => f.diaSemana !== d)) : agregar(d))}
                className={cn('relative w-10 h-5 rounded-full transition-colors flex-shrink-0', activo ? 'bg-brand-500' : 'bg-gray-300')} aria-label={`${activo ? 'Quitar' : 'Agregar'} ${l}`}>
                <span className={cn('absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform', activo && 'translate-x-5')} />
              </button>
              <span className={cn('w-24 text-sm font-medium', activo ? 'text-gray-800' : 'text-gray-400')}>{l}</span>
              {!activo && <span className="text-sm text-gray-400">No atiende</span>}
            </div>
            {activo && (
              <div className="mt-2 space-y-2 sm:pl-[52px]">
                {items.map(({ f, i }) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <TimeInput value={hhmm(f.horaInicio)} onChange={(e) => cambiar(i, { horaInicio: e.target.value })} className={`${input} w-24`} />
                    <span className="text-gray-400 text-sm">a</span>
                    <TimeInput value={hhmm(f.horaFin)} onChange={(e) => cambiar(i, { horaFin: e.target.value })} className={`${input} w-24`} />
                    <select value={f.duracionSlotMin} onChange={(e) => cambiar(i, { duracionSlotMin: Number(e.target.value) })} className={input} aria-label="Intervalo de la agenda">
                      {DURACIONES.map((m) => <option key={m} value={m}>cada {m}'</option>)}
                    </select>
                    {haySedes && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-4 h-4 text-brand-600" />
                        <select value={f.sedeId ?? ''} onChange={(e) => cambiar(i, { sedeId: e.target.value || null })} className={cn(input, !f.sedeId && 'border-amber-400')} aria-label="Consultorio">
                          <option value="">Elegí consultorio…</option>
                          {sedes!.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                        </select>
                      </span>
                    )}
                    {items.length > 1 && <button type="button" onClick={() => quitar(i)} className="p-1 text-gray-400 hover:text-red-600" aria-label="Quitar horario"><X className="w-4 h-4" /></button>}
                  </div>
                ))}
                <button type="button" onClick={() => agregar(d)} className="flex items-center gap-1 text-xs text-brand-700 hover:underline">
                  <Plus className="w-3.5 h-3.5" /> {haySedes ? 'Agregar otro horario (otro consultorio)' : 'Agregar otro horario'}
                </button>
              </div>
            )}
          </div>
        )
      })}
      {!haySedes && <p className="text-xs text-gray-500">Si atiende en más de un lugar, cargá los consultorios en Configuración y acá vas a poder elegir dónde atiende en cada horario.</p>}
    </div>
  )
}

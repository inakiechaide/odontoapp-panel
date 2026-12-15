'use client'

// Atajos para dar turno: en 1 semana, 2 semanas, 1 mes, etc.
import { cn, ymd } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'

export const PLAZOS: { label: string; dias?: number; meses?: number }[] = [
  { label: '1 sem.', dias: 7 },
  { label: '2 sem.', dias: 14 },
  { label: '3 sem.', dias: 21 },
  { label: '1 mes', meses: 1 },
  { label: '3 meses', meses: 3 },
  { label: '6 meses', meses: 6 },
]

export function fechaEn(p: { dias?: number; meses?: number }, desde = new Date()) {
  const d = new Date(desde)
  if (p.dias) d.setDate(d.getDate() + p.dias)
  if (p.meses) d.setMonth(d.getMonth() + p.meses)
  if (d.getDay() === 0) d.setDate(d.getDate() + 1) // domingo → lunes
  return ymd(d)
}

// Fila de chips dentro de un formulario (elige la fecha)
export function ChipsFecha({ value, onPick, desde }: { value?: string; onPick: (fecha: string) => void; desde?: Date }) {
  const base = desde ?? new Date()
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
      {[{ label: 'Hoy' }, ...PLAZOS].map((p) => {
        const f = p.label === 'Hoy' ? ymd(base) : fechaEn(p, base)
        return (
          <button key={p.label} type="button" onClick={() => onPick(f)}
            className={cn('flex-shrink-0 px-2.5 py-1 rounded-full text-xs border whitespace-nowrap',
              value === f ? 'bg-brand-600 text-white border-brand-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>
            {p.label}
          </button>
        )
      })}
    </div>
  )
}

// Botones que abren "Nuevo turno" con el paciente y la fecha ya puestos
export function DarTurnoRapido({ patient, dentistId, desde, className, grande }: {
  patient: any; dentistId?: string | null; desde?: Date; className?: string; grande?: boolean
}) {
  const openModal = useUIStore((s) => s.openModal)
  const abrir = (fecha?: string) => openModal('new-appointment', {
    prefillFecha: fecha,
    prefillDentistId: dentistId ?? undefined,
    prefillPatient: {
      id: patient.id, nombre: patient.nombre, apellido: patient.apellido,
      telefonoWhatsapp: patient.telefonoWhatsapp ?? null, obraSocial: patient.obraSocial ?? null, alergias: patient.alergias ?? [],
    },
  })
  const btn = grande ? 'py-3 rounded-xl text-sm font-medium' : 'py-1.5 rounded-lg text-xs'
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {PLAZOS.map((p) => (
          <button key={p.label} type="button" onClick={() => abrir(fechaEn(p, desde))}
            className={cn('border border-gray-300 text-gray-700 hover:bg-brand-50 hover:border-brand-300', btn)}>
            {p.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => abrir()} className={cn('w-full text-brand-700 hover:bg-brand-50', btn)}>Elegir otra fecha…</button>
    </div>
  )
}

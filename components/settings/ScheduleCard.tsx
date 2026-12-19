'use client'

// Días y horarios de atención de un profesional (con consultorio en cada horario)
import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Save } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { FranjasEditor, errorFranjas, hhmm, useSedes, type Franja } from '@/components/settings/FranjasEditor'

interface ScheduleResponse {
  dias: { diaSemana: number; horaInicio: string; horaFin: string; duracionSlotMin: number; activo: boolean; sedeId?: string | null }[]
  ultimaModificacion: { fecha: string; por: string | null } | null
}

export default function ScheduleCard({ dentistId = 'me', titulo }: { dentistId?: string; titulo?: string }) {
  const qc = useQueryClient()
  const { data: sedes } = useSedes()
  const [franjas, setFranjas] = useState<Franja[]>([])
  const { data, isLoading } = useQuery<ScheduleResponse>({
    queryKey: ['schedules', dentistId],
    queryFn: async () => (await api.get(`/schedules/${dentistId}`)).data,
  })
  useEffect(() => {
    setFranjas((data?.dias ?? []).filter((d) => d.activo).map((d) => ({
      diaSemana: d.diaSemana, horaInicio: hhmm(d.horaInicio) || '09:00', horaFin: hhmm(d.horaFin) || '18:00', duracionSlotMin: d.duracionSlotMin ?? 30, sedeId: d.sedeId ?? null,
    })))
  }, [data])

  const guardar = useMutation({
    mutationFn: async () => {
      const dias = franjas.map((f) => ({ ...f, horaInicio: hhmm(f.horaInicio), horaFin: hhmm(f.horaFin), activo: true }))
      return (await api.put(`/schedules/${dentistId}`, { dias })).data
    },
    onSuccess: () => {
      toast.success('Horarios guardados')
      qc.invalidateQueries({ queryKey: ['schedules', dentistId] })
      qc.invalidateQueries({ queryKey: ['dentists'] })
      qc.invalidateQueries({ queryKey: ['agenda'] })
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'No se pudieron guardar los horarios'),
  })

  function onGuardar() {
    const err = errorFranjas(franjas.map((f) => ({ ...f, horaInicio: hhmm(f.horaInicio), horaFin: hhmm(f.horaFin) })))
    if (err) return toast.error(err)
    if (sedes?.length && franjas.some((f) => !f.sedeId)) return toast.error('Elegí el consultorio de cada horario')
    guardar.mutate()
  }

  const ultima = data?.ultimaModificacion
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6">
      <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-1">
        <CalendarClock className="w-5 h-5 text-brand-600" /> {titulo ?? 'Días y horarios de atención'}
      </h2>
      <p className="text-sm text-gray-500 mb-4">Si atiende en más de un consultorio, agregá un horario por cada lugar.</p>
      {isLoading ? <SkeletonBlock lines={5} /> : <FranjasEditor value={franjas} onChange={setFranjas} />}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
        <span className="text-xs text-gray-500">
          {ultima ? `Última modificación: ${ultima.por ?? 'sin dato'} · ${new Date(ultima.fecha).toLocaleString('es-AR')}` : ''}
        </span>
        <button onClick={onGuardar} disabled={guardar.isPending} className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium">
          <Save className="w-4 h-4" /> {guardar.isPending ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
  )
}

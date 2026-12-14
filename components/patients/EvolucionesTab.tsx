'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Ban, Plus } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useUIStore } from '@/stores/ui.store'
import { cn, formatDateTime } from '@/lib/utils'

interface Evolucion {
  id: string
  texto: string
  fecha: string
  authorNombre: string | null
  appointmentId: string | null
  anulada: boolean
  anuladaMotivo: string | null
  anuladaAt: string | null
  anuladaPor: string | null
}

// Historia clínica: evoluciones por fecha, con autor. No se editan: solo se anulan con motivo.
export function EvolucionesTab({ patientId }: { patientId: string }) {
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const puedeEscribir = user?.role !== 'RECEPTIONIST'
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [saving, setSaving] = useState(false)
  const [verAnuladas, setVerAnuladas] = useState(false)

  const { data, isLoading } = useQuery<Evolucion[]>({
    queryKey: ['patient-evolutions', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/evolutions`)).data,
  })

  async function guardar() {
    if (texto.trim().length < 3) return toast.error('Escribí la evolución')
    setSaving(true)
    try {
      await api.post(`/patients/${patientId}/evolutions`, { texto: texto.trim() })
      toast.success('Evolución registrada')
      setTexto('')
      setAbierto(false)
      qc.invalidateQueries({ queryKey: ['patient-evolutions', patientId] })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo registrar')
    } finally {
      setSaving(false)
    }
  }

  async function anular(ev: Evolucion) {
    const motivo = window.prompt('Motivo de la anulación (queda registrado):')
    if (!motivo?.trim()) return
    try {
      await api.post(`/evolutions/${ev.id}/anular`, { motivo: motivo.trim() })
      toast.success('Evolución anulada')
      qc.invalidateQueries({ queryKey: ['patient-evolutions', patientId] })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo anular')
    }
  }

  const lista = (data ?? []).filter((e) => verAnuladas || !e.anulada)
  const anuladas = (data ?? []).filter((e) => e.anulada).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">Las evoluciones quedan con fecha y autor y no se pueden editar ni borrar (solo anular con motivo).</p>
        {puedeEscribir && !abierto && (
          <button onClick={() => setAbierto(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
            <Plus className="w-3.5 h-3.5" /> Nueva evolución
          </button>
        )}
      </div>

      {abierto && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            placeholder="Qué se hizo, piezas, materiales, indicaciones, próximo paso…" />
          <div className="flex justify-end gap-2">
            <button onClick={() => { setAbierto(false); setTexto('') }} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancelar</button>
            <button onClick={guardar} disabled={saving} className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm disabled:opacity-60">
              {saving ? 'Guardando…' : 'Registrar'}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="p-8 text-center text-gray-400">Cargando…</div>
      ) : lista.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400">
          <FileText className="w-10 h-10 mx-auto mb-2 opacity-40" />
          <p>Sin evoluciones registradas</p>
        </div>
      ) : (
        <ol className="relative border-l-2 border-gray-200 ml-2 space-y-4">
          {lista.map((e) => (
            <li key={e.id} className="ml-4">
              <span className={cn('absolute -left-[7px] mt-1.5 w-3 h-3 rounded-full', e.anulada ? 'bg-gray-300' : 'bg-brand-500')} />
              <div className={cn('bg-white rounded-xl border p-4', e.anulada ? 'border-gray-200 opacity-60' : 'border-gray-200')}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-gray-500">
                    <span className="font-medium text-gray-700">{formatDateTime(e.fecha)}</span> · {e.authorNombre ?? '—'}
                    {e.appointmentId ? ' · en turno' : ''}
                  </p>
                  {!e.anulada && puedeEscribir && (
                    <button onClick={() => anular(e)} className="flex items-center gap-1 text-xs text-gray-400 hover:text-red-600" title="Anular">
                      <Ban className="w-3.5 h-3.5" /> Anular
                    </button>
                  )}
                </div>
                <p className={cn('text-sm text-gray-800 whitespace-pre-wrap mt-1.5', e.anulada && 'line-through')}>{e.texto}</p>
                {e.anulada && (
                  <p className="text-xs text-red-600 mt-1.5">Anulada{e.anuladaAt ? ` el ${formatDateTime(e.anuladaAt)}` : ''}{e.anuladaPor ? ` por ${e.anuladaPor}` : ''}: {e.anuladaMotivo}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {anuladas > 0 && (
        <button onClick={() => setVerAnuladas((v) => !v)} className="text-xs text-gray-500 underline">
          {verAnuladas ? 'Ocultar anuladas' : `Ver ${anuladas} anulada${anuladas > 1 ? 's' : ''}`}
        </button>
      )}
    </div>
  )
}

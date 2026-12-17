'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, History, Mic } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import { Odontogram, marcaKey, type OdontogramMark } from '@/components/odontogram/Odontogram'
import { DictadoOdontograma } from '@/components/odontogram/DictadoOdontograma'

interface Snapshot { id: string; marks: OdontogramMark[]; esInicial: boolean; createdAt: string; createdByNombre: string | null }

export function OdontogramaTab({ patientId, onDirtyChange, readOnly = false, compacto = false }: { patientId: string; onDirtyChange?: (dirty: boolean) => void; readOnly?: boolean; compacto?: boolean }) {
  const qc = useQueryClient()
  const [marks, setMarks] = useState<OdontogramMark[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dictando, setDictando] = useState(false)
  const [vista, setVista] = useState<string>('actual') // 'actual' | snapshot id

  const { data: actual } = useQuery<OdontogramMark[]>({
    queryKey: ['odontogram', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/odontogram`)).data ?? [],
  })
  const { data: historial } = useQuery<Snapshot[]>({
    queryKey: ['odontogram-history', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/odontogram/history`)).data ?? [],
  })

  useEffect(() => { if (actual && !dirty) setMarks(actual) }, [actual]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  // Aviso al cerrar o recargar la pestaña con cambios sin guardar
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const inicial = historial?.find((s) => s.esInicial)
  const snapshot = vista === 'actual' ? null : historial?.find((s) => s.id === vista)

  async function guardar() {
    setSaving(true)
    try {
      await api.put(`/patients/${patientId}/odontogram`, { marks })
      setDirty(false)
      toast.success('Odontograma guardado. Lo marcado en azul se sumó al plan de tratamiento.')
      qc.invalidateQueries({ queryKey: ['odontogram', patientId] })
      qc.invalidateQueries({ queryKey: ['patient-plan', patientId] })
      qc.invalidateQueries({ queryKey: ['odontogram-history', patientId] })
    } catch {
      toast.error('No se pudo guardar el odontograma')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-gray-400" />
          <select value={vista} onChange={(e) => setVista(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1.5"
            aria-label="Versión del odontograma">
            <option value="actual">Actual (editable)</option>
            {inicial && <option value={inicial.id}>Inicial · {formatDateTime(inicial.createdAt)}</option>}
            {historial?.filter((s) => !s.esInicial).map((s) => (
              <option key={s.id} value={s.id}>{formatDateTime(s.createdAt)}{s.createdByNombre ? ` · ${s.createdByNombre}` : ''}</option>
            ))}
          </select>
          {vista === 'actual' && (
            <span className={cn('text-sm', dirty ? 'text-amber-700 font-medium' : 'text-gray-500')}>
              {dirty ? 'Tenés cambios sin guardar' : 'Al día'}
            </span>
          )}
        </div>
        {vista === 'actual' ? (
          readOnly ? null : <div className="flex gap-2">
            <button onClick={() => setDictando((v) => !v)} className={cn('flex items-center gap-1.5 px-3 py-1.5 border text-sm rounded-lg', dictando ? 'bg-brand-50 border-brand-300 text-brand-800' : 'border-gray-300 text-gray-700 hover:bg-gray-50')}>
              <Mic className="w-3.5 h-3.5" /> Dictar
            </button>
            <button onClick={guardar} disabled={saving || !dirty} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar odontograma'}
            </button>
          </div>
        ) : (
          <button onClick={() => setVista('actual')} className="px-3 py-1.5 border border-gray-300 text-sm rounded-lg hover:bg-gray-50">Volver al actual</button>
        )}
      </div>

      {snapshot && (
        <p className="text-xs text-gray-500 bg-gray-50 rounded-lg p-2">
          Viendo {snapshot.esInicial ? 'el odontograma inicial' : 'una versión anterior'} del {formatDateTime(snapshot.createdAt)} (solo lectura).
        </p>
      )}

      {dictando && vista === 'actual' && !readOnly && (
        <DictadoOdontograma onCerrar={() => setDictando(false)} onAplicar={(nuevas) => {
          const m = new Map(marks.map((x) => [marcaKey(x), x]))
          nuevas.forEach((x) => m.set(marcaKey(x), x))
          setMarks(Array.from(m.values()))
          setDirty(true)
        }} />
      )}

      {vista === 'actual' ? (
        <Odontogram value={marks} readOnly={readOnly} compacto={compacto} onChange={(d) => { setMarks(d); setDirty(true) }} />
      ) : (
        <Odontogram value={snapshot?.marks ?? []} readOnly compacto={compacto} />
      )}

      {!historial?.length && (
        <p className="text-xs text-gray-400">La primera vez que guardes queda registrado como odontograma inicial.</p>
      )}

    </div>
  )
}

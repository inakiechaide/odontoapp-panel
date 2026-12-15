'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, FileText, History } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import { Odontogram, prestacionLabel, type OdontogramMark } from '@/components/odontogram/Odontogram'
import { BudgetEditor, type BudgetItemDraft } from '@/components/patients/CuentaTab'
import { useTreatmentsCatalog } from '@/hooks/useCatalog'

// Qué se presupuesta según lo marcado "a realizar" (azul) en el odontograma
const PRESTACION_DE: Record<string, { nombre: string; claves: string[] }> = {
  caries: { nombre: 'Restauración', claves: ['restaur', 'obtura', 'composite', 'resina'] },
  surco_cariado: { nombre: 'Restauración', claves: ['restaur', 'obtura', 'composite', 'resina'] },
  restauracion_filtrada: { nombre: 'Recambio de restauración', claves: ['recambio', 'restaur', 'obtura'] },
  conducto: { nombre: 'Tratamiento de conducto', claves: ['conducto', 'endodon'] },
  periapical: { nombre: 'Tratamiento de conducto', claves: ['conducto', 'endodon'] },
  resto_radicular: { nombre: 'Extracción', claves: ['extrac', 'exodon'] },
  extraccion: { nombre: 'Extracción', claves: ['extrac', 'exodon'] },
  corona_filtrada: { nombre: 'Corona', claves: ['corona'] },
  facetas: { nombre: 'Carillas / facetas', claves: ['carilla', 'faceta'] },
}

interface Snapshot { id: string; marks: OdontogramMark[]; esInicial: boolean; createdAt: string; createdByNombre: string | null }

export function OdontogramaTab({ patientId, onDirtyChange }: { patientId: string; onDirtyChange?: (dirty: boolean) => void }) {
  const qc = useQueryClient()
  const { data: catalogo } = useTreatmentsCatalog()
  const [marks, setMarks] = useState<OdontogramMark[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [vista, setVista] = useState<string>('actual') // 'actual' | snapshot id
  const [budgetItems, setBudgetItems] = useState<BudgetItemDraft[] | null>(null)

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
      toast.success('Odontograma guardado')
      qc.invalidateQueries({ queryKey: ['odontogram', patientId] })
      qc.invalidateQueries({ queryKey: ['odontogram-history', patientId] })
    } catch {
      toast.error('No se pudo guardar el odontograma')
    } finally {
      setSaving(false)
    }
  }

  // Lo marcado "a realizar" (azul) → ítems de presupuesto agrupados por prestación
  const porHacer = useMemo(() => marks.filter((m) => m.grupo === 'por_hacer'), [marks])
  function generarPresupuesto() {
    if (!porHacer.length) return toast.error('No hay prestaciones marcadas como "a realizar" (azul)')
    const grupos = new Map<string, { claves: string[]; dientes: Set<number> }>()
    for (const m of porHacer) {
      const base = String(m.tipo ?? '').split(':')[0]
      const def = PRESTACION_DE[base]
      const k = def?.nombre ?? prestacionLabel(m.tipo)
      if (!grupos.has(k)) grupos.set(k, { claves: def?.claves ?? [k.toLowerCase()], dientes: new Set() })
      grupos.get(k)!.dientes.add(m.diente)
    }
    const items: BudgetItemDraft[] = Array.from(grupos.entries()).map(([desc, { claves, dientes }]) => {
      const t = catalogo?.find((c) => claves.some((k) => c.nombre.toLowerCase().includes(k)))
      return {
        treatmentId: t?.id ?? null,
        descripcion: t?.nombre ?? desc,
        dientes: Array.from(dientes).sort((a, b) => a - b).join(', '),
        cantidad: dientes.size,
        precioUnitario: t?.precioArs != null ? String(Number(t.precioArs)) : '',
      }
    })
    setBudgetItems(items)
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
          <div className="flex gap-2">
            <button onClick={generarPresupuesto} className="flex items-center gap-1.5 px-3 py-1.5 border border-brand-200 text-brand-700 text-sm rounded-lg hover:bg-brand-50">
              <FileText className="w-3.5 h-3.5" /> Generar presupuesto ({porHacer.length})
            </button>
            <button onClick={guardar} disabled={saving || !dirty} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar'}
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

      {vista === 'actual' ? (
        <Odontogram value={marks} onChange={(d) => { setMarks(d); setDirty(true) }} />
      ) : (
        <Odontogram value={snapshot?.marks ?? []} readOnly />
      )}

      {!historial?.length && (
        <p className="text-xs text-gray-400">La primera vez que guardes queda registrado como odontograma inicial.</p>
      )}

      {budgetItems && <BudgetEditor patientId={patientId} initialItems={budgetItems} onClose={() => setBudgetItems(null)} />}
    </div>
  )
}

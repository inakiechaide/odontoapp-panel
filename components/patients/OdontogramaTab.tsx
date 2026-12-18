'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, History, Mic, Printer, GitCompare } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import { Odontogram, marcaKey, prestacionLabel, type OdontogramMark } from '@/components/odontogram/Odontogram'
import { DictadoOdontograma } from '@/components/odontogram/DictadoOdontograma'

const GRUPO: Record<string, string> = { existente: 'existente', por_hacer: 'a realizar', realizado: 'realizado' }
const CARA: Record<string, string> = { O: 'oclusal', V: 'vestibular', L: 'lingual/palatina', M: 'mesial', D: 'distal', APICE: 'ápice', FURCA: 'furca', MARGEN: 'margen', INTER: 'interdental', UNIDA: 'unida' }
const desc = (m: OdontogramMark) => `${prestacionLabel(m.tipo)}${m.cara && m.cara !== 'TODO' && CARA[m.cara] ? ` (${CARA[m.cara]})` : ''} · ${GRUPO[m.grupo] ?? m.grupo}`

// Diferencias entre dos versiones del odontograma, por pieza
export function diffOdontograma(a: OdontogramMark[], b: OdontogramMark[]) {
  const ma = new Map(a.map((x) => [marcaKey(x), x]))
  const mb = new Map(b.map((x) => [marcaKey(x), x]))
  const out: { diente: number; tipo: 'nuevo' | 'quitado' | 'cambio'; texto: string }[] = []
  mb.forEach((x, k) => {
    const y = ma.get(k)
    if (!y) out.push({ diente: x.diente, tipo: 'nuevo', texto: desc(x) })
    else if (y.tipo !== x.tipo || y.grupo !== x.grupo) out.push({ diente: x.diente, tipo: 'cambio', texto: `${desc(y)} → ${desc(x)}` })
  })
  ma.forEach((y, k) => { if (!mb.has(k)) out.push({ diente: y.diente, tipo: 'quitado', texto: desc(y) }) })
  return out.sort((p, q) => p.diente - q.diente)
}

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

  const [compA, setCompA] = useState('')
  const [compB, setCompB] = useState('actual')
  const inicial = historial?.find((s) => s.esInicial)
  const versiones = [{ id: 'actual', label: 'Actual', marks: actual ?? [] }, ...(historial ?? []).map((s) => ({ id: s.id, label: `${s.esInicial ? 'Inicial · ' : ''}${formatDateTime(s.createdAt)}`, marks: s.marks }))]
  const verA = versiones.find((v) => v.id === (compA || inicial?.id || versiones[versiones.length - 1]?.id))
  const verB = versiones.find((v) => v.id === compB)
  const diferencias = vista === 'comparar' && verA && verB ? diffOdontograma(verA.marks, verB.marks) : []
  const snapshot = vista === 'actual' || vista === 'comparar' ? null : historial?.find((s) => s.id === vista)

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
            {!!historial?.length && <option value="comparar">Comparar dos fechas…</option>}
          </select>
          {vista === 'actual' && (
            <span className={cn('text-sm', dirty ? 'text-amber-700 font-medium' : 'text-gray-500')}>
              {dirty ? 'Tenés cambios sin guardar' : 'Al día'}
            </span>
          )}
        </div>
        {vista === 'actual' ? (
          <div className="flex gap-2">
            <a href={`/imprimir/odontograma/${patientId}`} target="_blank" rel="noreferrer" title="Imprimir / PDF" className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50"><Printer className="w-3.5 h-3.5" /><span className="hidden sm:inline">Imprimir</span></a>
            {!!historial?.length && <button onClick={() => setVista('comparar')} className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50"><GitCompare className="w-3.5 h-3.5" /><span className="hidden sm:inline">Comparar</span></button>}
            {!readOnly && <>
            <button onClick={() => setDictando((v) => !v)} className={cn('flex items-center gap-1.5 px-3 py-1.5 border text-sm rounded-lg', dictando ? 'bg-brand-50 border-brand-300 text-brand-800' : 'border-gray-300 text-gray-700 hover:bg-gray-50')}>
              <Mic className="w-3.5 h-3.5" /> Dictar
            </button>
            <button onClick={guardar} disabled={saving || !dirty} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar odontograma'}
            </button>
            </>}
          </div>
        ) : (
          <div className="flex gap-2">
            {snapshot && <a href={`/imprimir/odontograma/${patientId}?version=${snapshot.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-sm rounded-lg hover:bg-gray-50"><Printer className="w-3.5 h-3.5" /> Imprimir</a>}
            <button onClick={() => setVista('actual')} className="px-3 py-1.5 border border-gray-300 text-sm rounded-lg hover:bg-gray-50">Volver al actual</button>
          </div>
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

      {vista === 'comparar' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-500">Desde</span>
            <select value={verA?.id ?? ''} onChange={(e) => setCompA(e.target.value)} className="border border-gray-300 rounded-lg px-2.5 py-1.5" aria-label="Versión anterior">
              {versiones.slice().reverse().map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
            <span className="text-gray-500">hasta</span>
            <select value={compB} onChange={(e) => setCompB(e.target.value)} className="border border-gray-300 rounded-lg px-2.5 py-1.5" aria-label="Versión posterior">
              {versiones.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="text-sm font-semibold text-gray-900 mb-2">{diferencias.length ? `${diferencias.length} cambio${diferencias.length !== 1 ? 's' : ''}` : 'Sin cambios entre estas fechas'}</p>
            {diferencias.length > 0 && (
              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                {diferencias.map((d, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-xs font-semibold bg-gray-100 rounded px-1.5 py-0.5 mt-0.5">{d.diente}</span>
                    <span className={cn('text-[11px] font-semibold uppercase mt-1 w-14 shrink-0', d.tipo === 'nuevo' ? 'text-emerald-700' : d.tipo === 'quitado' ? 'text-red-600' : 'text-amber-700')}>{d.tipo === 'nuevo' ? 'Nuevo' : d.tipo === 'quitado' ? 'Quitado' : 'Cambió'}</span>
                    <span className="text-gray-700">{d.texto}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid lg:grid-cols-2 gap-3">
            <div><p className="text-xs font-medium text-gray-500 mb-1">{verA?.label}</p><Odontogram value={verA?.marks ?? []} readOnly compacto /></div>
            <div><p className="text-xs font-medium text-gray-500 mb-1">{verB?.label}</p><Odontogram value={verB?.marks ?? []} readOnly compacto /></div>
          </div>
        </div>
      ) : vista === 'actual' ? (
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

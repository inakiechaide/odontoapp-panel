'use client'

// Autorizaciones de obras sociales: pedidas, aprobadas, rechazadas y vencidas
import { useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, FileCheck2, X } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { useObrasSociales } from '@/hooks/useCatalog'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { DateInput } from '@/components/ui/DateTime'
import { pedirTexto } from '@/components/ui/dialogs'

const ESTADOS: Record<string, { l: string; c: string }> = {
  PENDIENTE: { l: 'Pedida', c: 'bg-amber-50 text-amber-800 border-amber-200' },
  APROBADA: { l: 'Aprobada', c: 'bg-green-50 text-green-800 border-green-200' },
  RECHAZADA: { l: 'Rechazada', c: 'bg-red-50 text-red-700 border-red-200' },
  VENCIDA: { l: 'Vencida', c: 'bg-gray-100 text-gray-600 border-gray-200' },
  CANCELADA: { l: 'Cancelada', c: 'bg-gray-50 text-gray-500 border-gray-200' },
}

export function Autorizaciones() {
  const qc = useQueryClient()
  const [estado, setEstado] = useState('')
  const [nueva, setNueva] = useState(false)
  const { label: osLabel } = useObrasSociales()
  const { data, isLoading } = useQuery<any[]>({
    queryKey: ['autorizaciones', estado],
    queryFn: async () => (await api.get('/insurance/authorizations', { params: { status: estado || undefined } })).data,
  })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['autorizaciones'] })

  async function cambiar(a: any, status: string) {
    const body: any = { status }
    if (status === 'APROBADA') {
      const n = await pedirTexto({ titulo: 'Autorización aprobada', etiqueta: 'Número de autorización', valor: a.numeroAutorizacion ?? '', aceptar: 'Guardar' })
      if (n === null) return
      body.numeroAutorizacion = n
    }
    try { await api.put(`/insurance/authorizations/${a.id}`, body); refrescar() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo actualizar') }
  }

  const lista = data ?? []
  const vencenPronto = lista.filter((a) => a.status === 'APROBADA' && a.fechaVencimiento && new Date(a.fechaVencimiento).getTime() - Date.now() < 7 * 86400_000).length

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Autorizaciones</h1>
          <p className="text-sm text-gray-500 mt-0.5">Seguimiento de las prestaciones que la obra social tiene que autorizar.</p>
        </div>
        <button onClick={() => setNueva(true)} className="flex items-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700"><Plus className="w-4 h-4" /> Nueva autorización</button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[['', 'Todas'], ...Object.entries(ESTADOS).map(([k, v]) => [k, v.l])].map(([k, l]) => (
          <button key={k} onClick={() => setEstado(k)} className={cn('px-3 py-1.5 rounded-full text-sm border', estado === k ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>{l}</button>
        ))}
      </div>
      {vencenPronto > 0 && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{vencenPronto} autorización{vencenPronto > 1 ? 'es vencen' : ' vence'} en los próximos 7 días.</p>}
      <div className="bg-white rounded-xl border border-gray-200">
        {isLoading ? <SkeletonRows rows={4} /> : !lista.length ? (
          <EmptyState icon={FileCheck2} titulo="Sin autorizaciones" texto="Cargá las prestaciones que pediste a la obra social para seguir si se aprobaron y cuándo vencen." />
        ) : (
          <ul className="divide-y divide-gray-100">
            {lista.map((a) => (
              <li key={a.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[220px]">
                  <Link href={`/dashboard/pacientes/${a.patient?.id}`} className="font-medium text-gray-900 hover:underline">{a.patient?.apellido}, {a.patient?.nombre}</Link>
                  <p className="text-sm text-gray-700">{a.treatment?.nombre}{a.treatment?.codigoNomenclador ? <span className="ml-1.5 font-mono text-xs text-gray-500">{a.treatment.codigoNomenclador}</span> : null}</p>
                  <p className="text-xs text-gray-500">
                    {osLabel(a.obraSocial)}{a.patient?.nroAfiliado ? ` · afiliado ${a.patient.nroAfiliado}` : ''} · pedida {formatDate(a.fechaSolicitud.slice(0, 10))}
                    {a.numeroAutorizacion ? ` · N° ${a.numeroAutorizacion}` : ''}{a.fechaVencimiento ? ` · vence ${formatDate(a.fechaVencimiento.slice(0, 10))}` : ''}
                  </p>
                  {a.notas && <p className="text-xs text-gray-500 mt-0.5">{a.notas}</p>}
                </div>
                <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium border', ESTADOS[a.status]?.c)}>{ESTADOS[a.status]?.l ?? a.status}</span>
                <div className="flex gap-1">
                  {a.status === 'PENDIENTE' && <>
                    <button onClick={() => cambiar(a, 'APROBADA')} className="px-2.5 py-1 text-xs text-green-700 border border-green-200 rounded-lg hover:bg-green-50">Aprobada</button>
                    <button onClick={() => cambiar(a, 'RECHAZADA')} className="px-2.5 py-1 text-xs text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">Rechazada</button>
                  </>}
                  {(a.status === 'PENDIENTE' || a.status === 'APROBADA') && <button onClick={() => cambiar(a, 'CANCELADA')} title="Cancelar" className="p-1.5 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {nueva && <NuevaAutorizacion onClose={() => setNueva(false)} onOk={() => { setNueva(false); refrescar() }} />}
    </div>
  )
}

function NuevaAutorizacion({ onClose, onOk }: { onClose: () => void; onOk: () => void }) {
  const [q, setQ] = useState('')
  const [pac, setPac] = useState<any>(null)
  const [treatmentId, setTreatmentId] = useState('')
  const [fechaVencimiento, setFV] = useState('')
  const [notas, setNotas] = useState('')
  const [saving, setSaving] = useState(false)
  const { data: res } = useQuery<any>({ queryKey: ['auth-pac', q], queryFn: async () => (await api.get('/patients', { params: { q, limit: 6 } })).data, enabled: q.length >= 2 && !pac })
  const { data: trats } = useQuery<any[]>({ queryKey: ['treatments'], queryFn: async () => (await api.get('/treatments')).data })
  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  async function guardar() {
    setSaving(true)
    try { await api.post('/insurance/authorizations', { patientId: pac.id, treatmentId, fechaVencimiento: fechaVencimiento || null, notas }); toast.success('Autorización cargada'); onOk() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') } finally { setSaving(false) }
  }
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-semibold text-gray-900">Nueva autorización</h2>
        {pac ? (
          <div className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
            <span><b>{pac.apellido}, {pac.nombre}</b>{pac.obraSocial ? '' : <span className="text-red-600"> · sin obra social</span>}</span>
            <button onClick={() => setPac(null)} className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
          </div>
        ) : (
          <div>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar paciente…" className={input} />
            {(res?.data ?? []).map((p: any) => (
              <button key={p.id} onClick={() => setPac(p)} className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50 rounded-lg">{p.apellido}, {p.nombre} <span className="text-gray-400">{p.dni ?? ''}</span></button>
            ))}
          </div>
        )}
        <select value={treatmentId} onChange={(e) => setTreatmentId(e.target.value)} className={input} aria-label="Prestación">
          <option value="">Prestación…</option>
          {(trats ?? []).map((t) => <option key={t.id} value={t.id}>{t.nombre}{t.codigoNomenclador ? ` (${t.codigoNomenclador})` : ''}</option>)}
        </select>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Vence (si ya la tenés aprobada)</label>
          <DateInput value={fechaVencimiento} onChange={(e) => setFV(e.target.value)} className={input} />
        </div>
        <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Notas (opcional)" className={input} />
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
          <button onClick={guardar} disabled={saving || !pac || !treatmentId} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  )
}

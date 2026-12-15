'use client'

import { useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Pill, Ban, FileSignature, Paperclip, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDate, money } from '@/lib/utils'
import { useTreatmentsCatalog } from '@/hooks/useCatalog'

const STATUS_OPTS = [
  { v: 'PENDIENTE', l: 'Pendiente' },
  { v: 'EN_CURSO', l: 'En curso' },
  { v: 'COMPLETADO', l: 'Completado' },
  { v: 'PAUSADO', l: 'Pausado' },
  { v: 'CANCELADO', l: 'Cancelado' },
]

interface Attachment { id: string; nombreArchivo: string; categoria: string | null; referenciaId: string | null; url: string | null; createdAt: string }

export function TratamientosTab({ patientId }: { patientId: string }) {
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [verAnulados, setVerAnulados] = useState(false)
  const [form, setForm] = useState({ treatmentId: '', status: 'EN_CURSO', notasClinicas: '', presupuestoArs: '', dientes: '' })
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const destino = useRef<string | null>(null)

  const { data: catalogo } = useTreatmentsCatalog()
  const { data: tratamientos, isLoading } = useQuery({
    queryKey: ['patient-treatments', patientId],
    queryFn: async () => (await api.get(`/treatments/patient/${patientId}`)).data as any[],
  })
  const { data: adjuntos } = useQuery<Attachment[]>({
    queryKey: ['attachments', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/attachments`)).data,
  })
  const consentimientos = (adjuntos ?? []).filter((a) => a.categoria === 'Consentimiento')

  const createMut = useMutation({
    mutationFn: (d: any) => api.post(`/treatments/patient/${patientId}`, d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient-treatments', patientId] })
      setShowForm(false)
      setForm({ treatmentId: '', status: 'EN_CURSO', notasClinicas: '', presupuestoArs: '', dientes: '' })
      toast.success('Tratamiento registrado')
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Error al registrar'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, ...d }: any) => api.put(`/treatments/${id}`, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['patient-treatments', patientId] }); toast.success('Actualizado') },
  })

  async function anular(t: any) {
    const motivo = window.prompt(`Anular "${t.treatment?.nombre ?? 'tratamiento'}". Queda en la historia clínica como anulado. Motivo:`)
    if (!motivo?.trim()) return
    try {
      await api.delete(`/treatments/${t.id}`, { params: { motivo: motivo.trim() } })
      toast.success('Tratamiento anulado')
      qc.invalidateQueries({ queryKey: ['patient-treatments', patientId] })
    } catch {
      toast.error('No se pudo anular')
    }
  }

  function pedirArchivo(treatmentId: string) {
    destino.current = treatmentId
    fileRef.current?.click()
  }

  async function subirConsentimiento(file: File) {
    const ref = destino.current
    if (!ref) return
    setSubiendo(ref)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('categoria', 'Consentimiento')
      fd.append('referenciaId', ref)
      await api.post(`/patients/${patientId}/attachments`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Consentimiento adjuntado')
      qc.invalidateQueries({ queryKey: ['attachments', patientId] })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo subir el archivo')
    } finally {
      setSubiendo(null)
      destino.current = null
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleCreate = () => {
    if (!form.treatmentId) return toast.error('Seleccioná un tratamiento')
    createMut.mutate({
      treatmentId: form.treatmentId,
      status: form.status,
      notasClinicas: form.notasClinicas || undefined,
      presupuestoArs: form.presupuestoArs ? Number(form.presupuestoArs) : undefined,
      dientesAfectados: form.dientes ? form.dientes.split(',').map((s) => parseInt(s.trim())).filter(Boolean) : [],
    })
  }

  const input = 'px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 w-full'
  const lista = (tratamientos ?? []).filter((t) => verAnulados || !t.anulado)
  const anulados = (tratamientos ?? []).filter((t) => t.anulado).length

  return (
    <div className="space-y-4">
      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden"
        onChange={(e) => e.target.files?.[0] && subirConsentimiento(e.target.files[0])} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-800">Tratamientos clínicos</h3>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
          <Pill className="w-3.5 h-3.5" /> Registrar tratamiento
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-gray-500 mb-1">Tratamiento *</label>
              <select value={form.treatmentId} onChange={(e) => setForm((f) => ({ ...f, treatmentId: e.target.value }))} className={input}>
                <option value="">Seleccioná…</option>
                {catalogo?.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Estado</label>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={input}>
                {STATUS_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Presupuesto $</label>
              <input type="number" value={form.presupuestoArs} onChange={(e) => setForm((f) => ({ ...f, presupuestoArs: e.target.value }))} className={input} placeholder="0" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-500 mb-1">Piezas dentarias (FDI, separadas por coma)</label>
              <input value={form.dientes} onChange={(e) => setForm((f) => ({ ...f, dientes: e.target.value }))} className={input} placeholder="11, 21, 36" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-500 mb-1">Notas clínicas</label>
              <textarea value={form.notasClinicas} onChange={(e) => setForm((f) => ({ ...f, notasClinicas: e.target.value }))} rows={2} className={`${input} resize-none`} />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowForm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancelar</button>
            <button onClick={handleCreate} disabled={createMut.isPending} className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm disabled:opacity-60">
              {createMut.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {isLoading ? (
          <div className="p-6 text-center text-gray-400 text-sm">Cargando…</div>
        ) : lista.length === 0 ? (
          <div className="p-8 text-center text-gray-400"><Pill className="w-10 h-10 mx-auto mb-2 opacity-40" /><p>Sin tratamientos registrados</p></div>
        ) : (
          <>
          <div className="md:hidden divide-y divide-gray-100">
            {lista.map((t: any) => {
              const cons = consentimientos.filter((c) => c.referenciaId === t.id)
              return (
                <div key={t.id} className={cn('px-4 py-3 space-y-2', t.anulado && 'opacity-50')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={cn('text-sm font-medium text-gray-800', t.anulado && 'line-through')}>{t.treatment?.nombre ?? '—'}</p>
                      <p className="text-xs text-gray-400">
                        {formatDate(t.createdAt)}{t.dientesAfectados?.length ? ` · Piezas ${t.dientesAfectados.join(', ')}` : ''}
                        {t.presupuestoArs ? ` · ${money(t.presupuestoArs)}` : ''}
                      </p>
                    </div>
                    {!t.anulado && (
                      <button onClick={() => anular(t)} title="Anular" className="text-gray-300 hover:text-red-600 p-1"><Ban className="w-4 h-4" /></button>
                    )}
                  </div>
                  {t.notasClinicas && <p className="text-xs text-gray-500">{t.notasClinicas}</p>}
                  {t.anulado && <p className="text-xs text-red-600">Anulado: {t.anuladoMotivo}</p>}
                  <div className="flex flex-wrap items-center gap-3">
                    <select value={t.status} disabled={t.anulado} onChange={(e) => updateMut.mutate({ id: t.id, status: e.target.value })}
                      className="text-xs border border-gray-200 rounded px-2 py-1.5 focus:outline-none">
                      {STATUS_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                    </select>
                    {cons.map((c) => (
                      <a key={c.id} href={c.url ?? '#'} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-brand-700">
                        <FileSignature className="w-3.5 h-3.5" /> Consentimiento {formatDate(c.createdAt)}
                      </a>
                    ))}
                    {!t.anulado && (
                      <button onClick={() => pedirArchivo(t.id)} disabled={subiendo === t.id}
                        className={cn('flex items-center gap-1 text-xs', cons.length ? 'text-gray-400' : 'text-amber-700')}>
                        {subiendo === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
                        {cons.length ? 'Agregar otro' : 'Falta consentimiento firmado'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm min-w-[720px]">
            <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs font-medium text-gray-500 uppercase">
              <th className="text-left px-5 py-3">Tratamiento</th><th className="text-left px-4 py-3">Piezas</th>
              <th className="text-left px-4 py-3">Estado</th><th className="text-right px-4 py-3">Presupuesto</th>
              <th className="text-left px-4 py-3">Consentimiento</th><th className="px-4 py-3 w-10" />
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {lista.map((t: any) => {
                const cons = consentimientos.filter((c) => c.referenciaId === t.id)
                return (
                  <tr key={t.id} className={cn('hover:bg-gray-50 align-top', t.anulado && 'opacity-50')}>
                    <td className="px-5 py-3 font-medium text-gray-700">
                      <span className={cn(t.anulado && 'line-through')}>{t.treatment?.nombre ?? '—'}</span>
                      <span className="block text-xs text-gray-400 font-normal">{formatDate(t.createdAt)}</span>
                      {t.notasClinicas && <p className="text-xs text-gray-400 mt-0.5 font-normal">{t.notasClinicas}</p>}
                      {t.anulado && <p className="text-xs text-red-600 font-normal">Anulado: {t.anuladoMotivo}</p>}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{t.dientesAfectados?.join(', ') || '—'}</td>
                    <td className="px-4 py-3">
                      <select value={t.status} disabled={t.anulado} onChange={(e) => updateMut.mutate({ id: t.id, status: e.target.value })}
                        className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none">
                        {STATUS_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-600">{t.presupuestoArs ? money(t.presupuestoArs) : '—'}</td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        {cons.map((c) => (
                          <a key={c.id} href={c.url ?? '#'} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-brand-700 hover:underline">
                            <FileSignature className="w-3.5 h-3.5" /> {formatDate(c.createdAt)}
                          </a>
                        ))}
                        {!t.anulado && (
                          <button onClick={() => pedirArchivo(t.id)} disabled={subiendo === t.id}
                            className={cn('flex items-center gap-1 text-xs', cons.length ? 'text-gray-400 hover:text-gray-700' : 'text-amber-700 hover:text-amber-800')}>
                            {subiendo === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
                            {cons.length ? 'Agregar otro' : 'Falta: adjuntar firmado'}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {!t.anulado && (
                        <button onClick={() => anular(t)} title="Anular" className="text-gray-300 hover:text-red-600"><Ban className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          </>
        )}
      </div>
      {anulados > 0 && (
        <button onClick={() => setVerAnulados((v) => !v)} className="text-xs text-gray-500 underline">
          {verAnulados ? 'Ocultar anulados' : `Ver ${anulados} anulado${anulados > 1 ? 's' : ''}`}
        </button>
      )}
      <p className="text-xs text-gray-400">El consentimiento firmado se adjunta escaneado o como foto (también aparece en &quot;Estudios y fotos&quot;).</p>
    </div>
  )
}

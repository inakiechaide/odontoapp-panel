'use client'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

// Plantillas de documentos: consentimientos, indicaciones, certificados y derivaciones
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Pencil, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn } from '@/lib/utils'
import { useTemplates, type DocTemplate } from '@/hooks/useClinical'
import { useTreatmentsCatalog } from '@/hooks/useCatalog'

const TIPOS: Record<string, string> = {
  CONSENTIMIENTO: 'Consentimientos', INDICACIONES: 'Indicaciones', CERTIFICADO: 'Certificados', DERIVACION: 'Derivaciones', OTRO: 'Otros',
}
const VARIABLES = ['{paciente}', '{dni}', '{prestacion}', '{piezas}', '{profesional}', '{matricula}', '{fecha}', '{hora}', '{consultorio}', '{direccion}']

export default function TemplatesCard() {
  const qc = useQueryClient()
  const { data } = useTemplates()
  const { data: catalogo } = useTreatmentsCatalog()
  const [edit, setEdit] = useState<Partial<DocTemplate> | null>(null)
  const [saving, setSaving] = useState(false)

  const refrescar = () => qc.invalidateQueries({ queryKey: ['doc-templates'] })
  async function guardar() {
    if (!edit) return
    setSaving(true)
    try {
      const body = { tipo: edit.tipo, nombre: edit.nombre, texto: edit.texto, treatmentId: edit.treatmentId || null }
      if (edit.id) await api.put(`/document-templates/${edit.id}`, body)
      else await api.post('/document-templates', body)
      toast.success('Plantilla guardada')
      setEdit(null); refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar')
    } finally { setSaving(false) }
  }
  async function borrar(t: DocTemplate) {
    if (!(await confirmar({ titulo: `Quitar la plantilla "${t.nombre}"`, mensaje: 'Los documentos ya firmados no cambian.', aceptar: 'Quitar', peligro: true }))) return
    await api.delete(`/document-templates/${t.id}`).then(refrescar).catch(() => toast.error('No se pudo quitar'))
  }

  const grupos = Object.keys(TIPOS).map((k) => ({ k, items: (data ?? []).filter((t) => t.tipo === k) })).filter((g) => g.items.length)
  const input = 'w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2"><FileText className="w-4 h-4" /> Documentos y consentimientos</h2>
        <button onClick={() => setEdit({ tipo: 'CONSENTIMIENTO', nombre: '', texto: '' })} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
          <Plus className="w-4 h-4" /> Nueva
        </button>
      </div>
      <p className="text-sm text-gray-500 mb-4">Textos que se completan solos con los datos del paciente. Revisalos y adaptalos a tu práctica.</p>
      <div className="space-y-4">
        {grupos.map((g) => (
          <div key={g.k}>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-1.5">{TIPOS[g.k]}</p>
            <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
              {g.items.map((t) => (
                <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="flex-1 text-sm text-gray-800">{t.nombre}</span>
                  <button onClick={() => setEdit(t)} className="p-1.5 text-gray-400 hover:text-brand-700 rounded-lg" aria-label="Editar"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => borrar(t)} className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg" aria-label="Quitar"><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!grupos.length && <p className="text-sm text-gray-400">Todavía no hay plantillas (se cargan solas al actualizar el servidor).</p>}
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={() => setEdit(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
              <h3 className="font-semibold">{edit.id ? 'Editar plantilla' : 'Nueva plantilla'}</h3>
              <button onClick={() => setEdit(null)} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Cerrar"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={edit.tipo} onChange={(e) => setEdit({ ...edit, tipo: e.target.value })} className={input} aria-label="Tipo">
                  {Object.entries(TIPOS).map(([k, l]) => <option key={k} value={k}>{l.replace(/s$/, '')}</option>)}
                </select>
                <input value={edit.nombre ?? ''} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} className={input} placeholder="Nombre" />
              </div>
              {edit.tipo === 'CONSENTIMIENTO' && (
                <select value={edit.treatmentId ?? ''} onChange={(e) => setEdit({ ...edit, treatmentId: e.target.value || null })} className={input} aria-label="Prestación">
                  <option value="">Para cualquier prestación</option>
                  {(catalogo ?? []).map((t) => <option key={t.id} value={t.id}>Se sugiere para: {t.nombre}</option>)}
                </select>
              )}
              <textarea value={edit.texto ?? ''} onChange={(e) => setEdit({ ...edit, texto: e.target.value })} rows={14} className={cn(input, 'leading-relaxed')} />
              <div className="flex flex-wrap gap-1">
                {VARIABLES.map((v) => (
                  <button key={v} onClick={() => setEdit({ ...edit, texto: `${edit.texto ?? ''}${v}` })} className="px-2 py-0.5 text-xs font-mono bg-gray-100 rounded hover:bg-gray-200">{v}</button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-gray-100">
              <button onClick={() => setEdit(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
              <button onClick={guardar} disabled={saving} className="px-5 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-60">{saving ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

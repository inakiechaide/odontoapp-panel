'use client'

// Consultorios donde se atiende (ej: Berisso y La Plata). Cada horario de un profesional se asigna a uno.
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Plus, Pencil, Trash2, MapPin, Navigation } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useUIStore } from '@/stores/ui.store'
import { confirmar } from '@/components/ui/dialogs'
import { useSedes } from '@/components/settings/FranjasEditor'

const vacio = { nombre: '', direccion: '', localidad: '', telefono: '', indicaciones: '', mapsUrl: '' }
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function ConsultoriosCard({ embebido = false }: { embebido?: boolean }) {
  const qc = useQueryClient()
  const esAdmin = useUIStore((s) => s.user?.role) === 'ADMIN'
  const { data: sedes } = useSedes()
  const [edit, setEdit] = useState<any>(null) // null = cerrado; {id?} = formulario
  const [saving, setSaving] = useState(false)

  async function guardar() {
    setSaving(true)
    try {
      if (edit.id) await api.put(`/sedes/${edit.id}`, edit)
      else await api.post('/sedes', edit)
      toast.success('Consultorio guardado')
      setEdit(null)
      qc.invalidateQueries({ queryKey: ['sedes'] })
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') } finally { setSaving(false) }
  }
  async function borrar(s: any) {
    if (!(await confirmar({ titulo: `Quitar ${s.nombre}`, mensaje: 'Los horarios que estaban en este lugar quedan sin lugar asignado. Los turnos no se borran.', aceptar: 'Quitar', peligro: true }))) return
    await api.delete(`/sedes/${s.id}`)
    qc.invalidateQueries({ queryKey: ['sedes'] })
  }
  const set = (k: string, v: string) => setEdit((p: any) => ({ ...p, [k]: v }))

  return (
    <div className={embebido ? 'space-y-3' : 'bg-white rounded-xl border border-gray-200 p-5 space-y-4'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-gray-900 flex items-center gap-2"><MapPin className="w-4 h-4 text-brand-600" /> Dónde atienden</h2>
          <p className="text-sm text-gray-500 mt-0.5">La dirección del consultorio. Si atienden en más de un lugar (ej: Berisso y La Plata), agregá cada uno y en Profesionales elegís dónde atiende cada horario.</p>
        </div>
        {esAdmin && !edit && <button onClick={() => setEdit({ ...vacio })} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700"><Plus className="w-4 h-4" /> {sedes?.length ? 'Agregar otro lugar' : 'Cargar dirección'}</button>}
      </div>

      {!sedes?.length && !edit && <p className="text-sm text-gray-500">Todavía no está cargada la dirección. Cargala para que aparezca en presupuestos, certificados y el enlace de turnos (con el botón “Cómo llegar”).</p>}

      {!!sedes?.length && (
        <ul className="divide-y divide-gray-100">
          {sedes.map((s: any) => (
            <li key={s.id} className="py-2.5 flex items-start gap-3">
              <MapPin className="w-4 h-4 text-brand-600 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900">{s.nombre}</p>
                <p className="text-sm text-gray-500">{[s.direccion, s.localidad, s.telefono].filter(Boolean).join(' · ') || 'Sin dirección cargada'}</p>
                {s.indicaciones && <p className="text-xs text-gray-500">{s.indicaciones}</p>}
                {s.comoLlegar && <a href={s.comoLlegar} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline mt-0.5"><Navigation className="w-3 h-3" /> Ver en Google Maps</a>}
              </div>
              {esAdmin && <>
                <button onClick={() => setEdit({ ...vacio, ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v ?? ''])) })} className="p-1.5 text-gray-400 hover:text-brand-600" aria-label="Editar"><Pencil className="w-4 h-4" /></button>
                <button onClick={() => borrar(s)} className="p-1.5 text-gray-400 hover:text-red-600" aria-label="Quitar"><Trash2 className="w-4 h-4" /></button>
              </>}
            </li>
          ))}
        </ul>
      )}

      {edit && (
        <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 space-y-3">
          <p className="text-sm font-semibold text-gray-900">{edit.id ? 'Editar lugar' : sedes?.length ? 'Nuevo lugar de atención' : 'Dirección del consultorio'}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block"><span className="block text-xs text-gray-500 mb-1">Nombre del lugar (lo ve el paciente si hay más de uno)</span><input autoFocus value={edit.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej: Berisso" className={input} /></label>
            <label className="block"><span className="block text-xs text-gray-500 mb-1">Teléfono</span><input value={edit.telefono} onChange={(e) => set('telefono', e.target.value)} inputMode="tel" className={input} /></label>
            <label className="block"><span className="block text-xs text-gray-500 mb-1">Dirección</span><input value={edit.direccion} onChange={(e) => set('direccion', e.target.value)} placeholder="Ej: Calle 8 N° 4120" className={input} /></label>
            <label className="block"><span className="block text-xs text-gray-500 mb-1">Localidad</span><input value={edit.localidad} onChange={(e) => set('localidad', e.target.value)} placeholder="Ej: Berisso" className={input} /></label>
          </div>
          <label className="block"><span className="block text-xs text-gray-500 mb-1">Link de Google Maps (opcional)</span><input value={edit.mapsUrl} onChange={(e) => set('mapsUrl', e.target.value.trim())} inputMode="url" placeholder="https://maps.app.goo.gl/…" className={input} />
            <span className="block text-[11px] text-gray-500 mt-1">En Google Maps buscá el consultorio → Compartir → Copiar vínculo. Si lo dejás vacío, se arma solo con la dirección.</span></label>
          <label className="block"><span className="block text-xs text-gray-500 mb-1">Indicaciones para llegar (opcional)</span><input value={edit.indicaciones} onChange={(e) => set('indicaciones', e.target.value)} placeholder="Ej: Timbre 2B, al lado de la farmacia" className={input} /></label>
          <div className="flex justify-end gap-2">
            <button onClick={() => setEdit(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
            <button onClick={guardar} disabled={saving || !edit.nombre?.trim()} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      )}
    </div>
  )
}

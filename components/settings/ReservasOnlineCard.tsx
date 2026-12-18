'use client'

// Configuración de los turnos por internet
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe, Copy, RefreshCw, ExternalLink, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import { useDentists, dentistName } from '@/hooks/useCatalog'
import { confirmar } from '@/components/ui/dialogs'

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function ReservasOnlineCard() {
  const qc = useQueryClient()
  const esAdmin = useUIStore((s) => s.user?.role) === 'ADMIN'
  const { data: dentists } = useDentists()
  const { data: cfg } = useQuery<any>({ queryKey: ['reservas-config'], queryFn: async () => (await api.get('/reservas-online/config')).data })
  const [f, setF] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (cfg) setF(cfg) }, [cfg])
  if (!f) return null

  const link = typeof window !== 'undefined' ? `${window.location.origin}/reservar/${f.slug}` : ''
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))
  async function guardar(extra?: any) {
    setSaving(true)
    try { const r = (await api.put('/reservas-online/config', { ...f, ...extra })).data; setF(r); qc.setQueryData(['reservas-config'], r); toast.success('Guardado') }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') } finally { setSaving(false) }
  }
  async function regenerar() {
    if (!(await confirmar({ titulo: 'Cambiar el enlace', mensaje: 'El enlace actual deja de funcionar. Usalo si se difundió donde no querías.', aceptar: 'Cambiar enlace', peligro: true }))) return
    const r = (await api.post('/reservas-online/config/regenerar')).data; setF(r); qc.setQueryData(['reservas-config'], r)
  }
  const num = (k: string, label: string, sufijo: string) => (
    <label className="block">
      <span className="block text-xs text-gray-500 mb-1">{label}</span>
      <span className="flex items-center gap-1.5"><input disabled={!esAdmin} inputMode="numeric" value={f[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} className={cn(input, 'w-20')} /><span className="text-sm text-gray-500">{sufijo}</span></span>
    </label>
  )

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Globe className="w-4 h-4 text-brand-600" /> Turnos por internet</h2>
          <p className="text-sm text-gray-500 mt-0.5">Un enlace para que los pacientes pidan turno solos, en los horarios libres.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" disabled={!esAdmin} checked={f.activo} onChange={(e) => guardar({ activo: e.target.checked })} className="w-5 h-5 rounded" />
          {f.activo ? 'Activado' : 'Apagado'}
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
        <code className="text-xs sm:text-sm text-gray-800 break-all flex-1 min-w-0">{link}</code>
        <button onClick={() => { navigator.clipboard?.writeText(link); toast.success('Enlace copiado') }} className="p-1.5 rounded hover:bg-white text-gray-600" title="Copiar"><Copy className="w-4 h-4" /></button>
        <a href={link} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-white text-gray-600" title="Abrir"><ExternalLink className="w-4 h-4" /></a>
        {esAdmin && <button onClick={regenerar} className="p-1.5 rounded hover:bg-white text-gray-600" title="Cambiar el enlace"><RefreshCw className="w-4 h-4" /></button>}
      </div>

      <div>
        <p className="text-xs text-gray-500 mb-1.5">Profesionales que aparecen</p>
        <div className="flex flex-wrap gap-2">
          {(dentists ?? []).map((d: any) => {
            const on = f.dentistIds.includes(d.id)
            return (
              <button key={d.id} disabled={!esAdmin} onClick={() => set('dentistIds', on ? f.dentistIds.filter((x: string) => x !== d.id) : [...f.dentistIds, d.id])}
                className={cn('px-3 py-1.5 rounded-full text-sm border', on ? 'bg-brand-50 border-brand-400 text-brand-800' : 'border-gray-300 text-gray-600')}>{dentistName(d)}</button>
            )
          })}
        </div>
      </div>

      {(dentists ?? []).filter((d: any) => f.dentistIds.includes(d.id) && !d.schedules?.some((x: any) => x.activo)).map((d: any) => (
        <p key={d.id} className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{dentistName(d)} no tiene horarios de atención cargados, así que no va a mostrar turnos. Cargalos en Profesionales.</p>
      ))}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {num('duracionMin', 'Duración del turno', 'min')}
        {num('anticipacionHoras', 'Anticipación mínima', 'horas')}
        {num('diasMax', 'Hasta', 'días')}
        {num('maxPorDia', 'Máximo por día', 'pedidos')}
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" disabled={!esAdmin} checked={f.requiereAprobacion} onChange={(e) => set('requiereAprobacion', e.target.checked)} className="mt-0.5 w-4 h-4 rounded" />
          <span>El consultorio aprueba cada pedido <span className="text-gray-500">(recomendado: el horario queda reservado y lo confirmás desde Inicio)</span></span>
        </label>
        {!f.requiereAprobacion && <p className="text-xs text-amber-800 ml-6">Sin aprobación, el turno queda confirmado apenas lo piden. Revisá igual los turnos nuevos en la agenda.</p>}
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" disabled={!esAdmin} checked={f.soloPacientes} onChange={(e) => set('soloPacientes', e.target.checked)} className="mt-0.5 w-4 h-4 rounded" />
          <span>Solo pacientes que ya están cargados <span className="text-gray-500">(por su WhatsApp)</span></span>
        </label>
      </div>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">Mensaje para el paciente (opcional)</span>
        <textarea disabled={!esAdmin} value={f.mensaje ?? ''} onChange={(e) => set('mensaje', e.target.value)} rows={2} maxLength={500} placeholder="Ej: Para urgencias escribinos por WhatsApp." className={cn(input, 'resize-none')} />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <p className="text-xs text-gray-500 flex items-start gap-1.5 max-w-md"><ShieldCheck className="w-4 h-4 text-green-600 shrink-0" /> Cada celular puede tener un solo pedido pendiente, hay pocos pedidos por conexión y un máximo por día. No hace falta que el WhatsApp esté conectado: el paciente ve todo en pantalla. Si el enlace se difunde donde no querías, cambialo.</p>
        {esAdmin && <button onClick={() => guardar()} disabled={saving} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>}
      </div>
    </div>
  )
}

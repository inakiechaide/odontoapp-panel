'use client'

// Configuración de los turnos por internet
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe, Copy, RefreshCw, ExternalLink, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import { useDentists, dentistName } from '@/hooks/useCatalog'
import { confirmar } from '@/components/ui/dialogs'
import { useSedes } from '@/components/settings/FranjasEditor'

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function ReservasOnlineCard() {
  const qc = useQueryClient()
  const esAdmin = useUIStore((s) => s.user?.role) === 'ADMIN'
  const { data: dentists } = useDentists()
  const { data: sedes } = useSedes()
  const { data: cfg } = useQuery<any>({ queryKey: ['reservas-config'], queryFn: async () => (await api.get('/reservas-online/config')).data })
  const [f, setF] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const timer = useRef<any>(null)
  useEffect(() => { if (cfg && !f) setF(cfg) }, [cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null

  const link = typeof window !== 'undefined' ? `${window.location.origin}/reservar/${f.slug}` : ''
  // Cada cambio se guarda solo (con una pequeña espera para los números y el mensaje)
  async function guardar(nuevo: any) {
    setSaving(true)
    try { const r = (await api.put('/reservas-online/config', nuevo)).data; qc.setQueryData(['reservas-config'], r); setF((p: any) => ({ ...p, slug: r.slug, problema: r.problema })) }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') } finally { setSaving(false) }
  }
  const set = (k: string, v: any, espera = 0) => {
    const nuevo = { ...f, [k]: v }
    setF(nuevo)
    if (!esAdmin) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; guardar(nuevo) }, espera)
  }
  const conHorario = (dentists ?? []).filter((d: any) => f.dentistIds.includes(d.id) && d.schedules?.some((x: any) => x.activo))
  // Lo que dice el servidor manda; si todavía no respondió, se calcula acá
  const problema = f.problema !== undefined && !saving && !timer.current ? (f.problema ? `${f.problema}.` : null)
    : !f.activo ? 'Está apagado: activalo arriba a la derecha.'
    : !f.dentistIds.length ? 'Elegí al menos un profesional para que el enlace funcione.'
    : !conHorario.length ? 'Los profesionales elegidos no tienen horarios de atención cargados (se cargan en Profesionales).'
    : null
  async function regenerar() {
    if (!(await confirmar({ titulo: 'Cambiar el enlace', mensaje: 'El enlace actual deja de funcionar. Usalo si se difundió donde no querías.', aceptar: 'Cambiar enlace', peligro: true }))) return
    const r = (await api.post('/reservas-online/config/regenerar')).data; setF((p: any) => ({ ...p, slug: r.slug })); qc.setQueryData(['reservas-config'], r)
  }
  const num = (k: string, label: string, sufijo: string) => (
    <label className="block">
      <span className="block text-xs text-gray-500 mb-1">{label}</span>
      <span className="flex items-center gap-1.5"><input disabled={!esAdmin} inputMode="numeric" value={f[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''), 900)} className={cn(input, 'w-20')} /><span className="text-sm text-gray-500">{sufijo}</span></span>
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
          <input type="checkbox" disabled={!esAdmin} checked={f.activo} onChange={(e) => set('activo', e.target.checked)} className="w-5 h-5 rounded" />
          {f.activo ? 'Activado' : 'Apagado'}
        </label>
      </div>

      {problema
        ? <p className="flex items-start gap-2 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> <span className="flex-1">El enlace todavía no funciona. {problema}</span>
            {!f.activo && esAdmin && <button onClick={() => set('activo', true)} className="shrink-0 px-3 py-1 bg-brand-600 text-white rounded-lg text-sm font-medium">Activar</button>}</p>
        : <p className="flex items-center gap-2 text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2"><CheckCircle2 className="w-4 h-4" /> Funcionando: los pacientes ya pueden pedir turno con este enlace.{saving ? ' Guardando…' : ''}</p>}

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

      {(sedes?.length ?? 0) > 1 && (dentists ?? []).filter((d: any) => f.dentistIds.includes(d.id) && d.schedules?.some((x: any) => x.activo !== false && !x.sedeId)).map((d: any) => (
        <p key={`sin-${d.id}`} className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{dentistName(d)} tiene horarios sin consultorio asignado: esos horarios no se ofrecen por internet. Asignalos en Profesionales.</p>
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
        <textarea disabled={!esAdmin} value={f.mensaje ?? ''} onChange={(e) => set('mensaje', e.target.value, 900)} rows={2} maxLength={500} placeholder="Ej: Para urgencias escribinos por WhatsApp." className={cn(input, 'resize-none')} />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <p className="text-xs text-gray-500 flex items-start gap-1.5 max-w-md"><ShieldCheck className="w-4 h-4 text-green-600 shrink-0" /> Cada celular puede tener un solo pedido pendiente, hay pocos pedidos por conexión y un máximo por día. No hace falta que el WhatsApp esté conectado: el paciente ve todo en pantalla. Si el enlace se difunde donde no querías, cambialo.</p>
        <span className="text-xs text-gray-500">{saving ? 'Guardando…' : 'Los cambios se guardan solos'}</span>
      </div>
    </div>
  )
}

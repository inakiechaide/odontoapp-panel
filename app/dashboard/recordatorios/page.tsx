'use client'
import { EmptyState } from '@/components/ui/EmptyState'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { TimeInput } from '@/components/ui/DateTime'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import Link from 'next/link'
import { Bell, Clock, Send, Save, MessageSquare, CheckCircle2, XCircle, Wifi, WifiOff, Loader2, History } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDate, formatDateTime } from '@/lib/utils'

interface ReminderSettings {
  id: string
  activo: boolean
  horaEnvio: string
  plantilla: string
  ultimaEjecucionFecha: string | null
}

const PLACEHOLDERS = [
  { tag: '{nombre}', desc: 'Nombre del paciente' },
  { tag: '{apellido}', desc: 'Apellido' },
  { tag: '{fecha}', desc: 'Fecha del turno (DD/MM)' },
  { tag: '{hora}', desc: 'Hora del turno (HH:MM)' },
  { tag: '{tratamiento}', desc: 'Tratamiento del turno' },
  { tag: '{profesional}', desc: 'Nombre del profesional' },
  { tag: '{consultorio}', desc: 'Nombre del consultorio (Configuración)' },
]

export default function RecordatoriosPage() {
  const qc = useQueryClient()
  const [activo, setActivo] = useState(true)
  const [horaEnvio, setHoraEnvio] = useState('18:00')
  const [plantilla, setPlantilla] = useState('')
  const [plantillaDeb] = useDebounce(plantilla, 500)
  const [dias, setDias] = useState(1)
  const [reenviar, setReenviar] = useState(false)
  const [siguiendo, setSiguiendo] = useState(false)

  const { data: settings, isLoading } = useQuery<ReminderSettings>({
    queryKey: ['reminder-settings'],
    queryFn: async () => (await api.get('/reminders/settings')).data,
  })

  useEffect(() => {
    if (settings) {
      setActivo(settings.activo)
      setHoraEnvio(settings.horaEnvio)
      setPlantilla(settings.plantilla)
    }
  }, [settings])

  const { data: preview, isFetching: cargandoPreview } = useQuery<any>({
    queryKey: ['reminder-preview', dias, plantillaDeb],
    queryFn: async () => (await api.get('/reminders/preview', { params: { dias, plantilla: plantillaDeb || undefined } })).data,
    enabled: !!settings,
  })

  const { data: estado } = useQuery<any>({
    queryKey: ['reminder-run-status'],
    queryFn: async () => (await api.get('/reminders/run-status')).data,
    refetchInterval: siguiendo ? 3000 : false,
  })

  useEffect(() => {
    if (siguiendo && estado && !estado.enCurso) {
      setSiguiendo(false)
      toast.success(`Envío terminado: ${estado.enviados} enviados${estado.fallidos ? `, ${estado.fallidos} con error` : ''}`)
      qc.invalidateQueries({ queryKey: ['reminder-log'] })
      qc.invalidateQueries({ queryKey: ['reminder-preview'] })
    }
  }, [estado, siguiendo, qc])

  const { data: log } = useQuery<any[]>({
    queryKey: ['reminder-log'],
    queryFn: async () => (await api.get('/reminders/log', { params: { limit: 100 } })).data,
  })

  const saveMut = useMutation({
    mutationFn: (data: Partial<ReminderSettings>) => api.put('/reminders/settings', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reminder-settings'] })
      toast.success('Configuración guardada')
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Error al guardar'),
  })

  const runMut = useMutation({
    mutationFn: () => api.post('/reminders/run', { dias, reenviar }),
    onSuccess: (res: any) => {
      const n = res?.data?.encolados ?? 0
      if (n === 0) toast.info('No hay a quién enviar (o ya se les envió)')
      else { toast.success(`Enviando ${n} recordatorio${n > 1 ? 's' : ''}… podés seguir usando el panel`); setSiguiendo(true) }
      qc.invalidateQueries({ queryKey: ['reminder-run-status'] })
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Error al enviar'),
  })

  const handleSave = () => {
    if (!plantilla.trim()) return toast.error('El mensaje no puede estar vacío')
    saveMut.mutate({ activo, horaEnvio, plantilla })
  }

  const aEnviar = reenviar ? (preview?.aEnviar ?? 0) + (preview?.yaEnviados ?? 0) : preview?.aEnviar ?? 0
  const enviarAhora = async () => {
    if (!preview?.whatsappConectado) return toast.error('WhatsApp no está conectado. Conectalo en Configuración.')
    if (!aEnviar) return toast.info('No hay a quién enviar')
    const cuando = dias === 0 ? 'de HOY' : 'de MAÑANA'
    if (!(await confirmar({ titulo: `Enviar recordatorio a ${aEnviar} paciente${aEnviar > 1 ? 's' : ''}`, mensaje: `Turnos ${cuando}. Se mandan por WhatsApp de a uno, con unos segundos de pausa entre cada uno.`, aceptar: 'Enviar ahora' }))) return
    runMut.mutate()
  }

  const input = 'px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'
  if (isLoading) return <div className="max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-4"><SkeletonBlock lines={6} /><SkeletonBlock lines={6} /></div>

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Recordatorios</h1>
        <p className="text-sm text-gray-500 mt-0.5">Avisos de turno por WhatsApp: automáticos todos los días o enviados a mano.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Configuración */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between">
            <div>
              <p className="font-semibold text-gray-800">Envío automático diario</p>
              <p className="text-sm text-gray-500 mt-0.5">
                {activo ? `Todos los días a las ${horaEnvio} se avisa a los turnos de mañana` : 'Desactivado: se envía solo con el botón'}
              </p>
              {settings?.ultimaEjecucionFecha && <p className="text-xs text-gray-400 mt-1">Último envío automático: {formatDate(settings.ultimaEjecucionFecha.slice(0, 10))}</p>}
            </div>
            <button onClick={() => setActivo((a) => !a)} aria-label="Activar envío automático"
              className={cn('relative w-12 h-6 rounded-full transition-colors flex-shrink-0', activo ? 'bg-green-500' : 'bg-gray-300')}>
              <span className={cn('absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform', activo && 'translate-x-6')} />
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <label className="font-semibold text-gray-800 flex items-center gap-2 mb-1"><Clock className="w-4 h-4 text-gray-400" /> Hora de envío</label>
            <p className="text-sm text-gray-400 mb-3">Si a esa hora WhatsApp está desconectado, lo vuelve a intentar cada minuto (hasta las 22 hs).</p>
            <TimeInput value={horaEnvio} onChange={(e) => setHoraEnvio(e.target.value)} className={cn(input, 'w-40')} />
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <label className="font-semibold text-gray-800 flex items-center gap-2 mb-1"><MessageSquare className="w-4 h-4 text-gray-400" /> Mensaje</label>
            <p className="text-sm text-gray-400 mb-3">Tocá un dato para insertarlo.</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {PLACEHOLDERS.map((p) => (
                <button key={p.tag} onClick={() => setPlantilla((x) => x + p.tag)} title={p.desc}
                  className="px-2 py-1 bg-brand-50 text-brand-700 text-xs rounded-md hover:bg-brand-100 font-mono">{p.tag}</button>
              ))}
            </div>
            <textarea value={plantilla} onChange={(e) => setPlantilla(e.target.value)} rows={5} className={cn(input, 'w-full resize-none')} />
            <button onClick={handleSave} disabled={saveMut.isPending}
              className="mt-3 flex items-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-60">
              <Save className="w-4 h-4" /> {saveMut.isPending ? 'Guardando…' : 'Guardar configuración'}
            </button>
          </div>
        </div>

        {/* Vista previa y envío manual */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-gray-800">Enviar ahora</p>
            {preview && (
              preview.whatsappConectado
                ? <span className="flex items-center gap-1 text-xs text-green-700"><Wifi className="w-3.5 h-3.5" /> WhatsApp conectado</span>
                : <Link href="/dashboard/configuracion?s=whatsapp" className="flex items-center gap-1 text-xs text-red-600 underline"><WifiOff className="w-3.5 h-3.5" /> WhatsApp desconectado</Link>
            )}
          </div>
          <div className="flex bg-gray-100 rounded-lg p-0.5 w-fit">
            {[[0, 'Turnos de hoy'], [1, 'Turnos de mañana']].map(([v, l]) => (
              <button key={v} onClick={() => setDias(v as number)}
                className={cn('px-3 py-1.5 text-xs font-medium rounded-md', dias === v ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500')}>{l}</button>
            ))}
          </div>

          {cargandoPreview && !preview ? <p className="text-sm text-gray-400">Calculando…</p> : preview && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-green-50 p-2"><p className="text-xl font-bold text-green-800">{preview.aEnviar}</p><p className="text-xs text-green-700">a enviar</p></div>
                <div className="rounded-lg bg-gray-50 p-2"><p className="text-xl font-bold text-gray-700">{preview.yaEnviados}</p><p className="text-xs text-gray-500">ya recibieron</p></div>
                <div className="rounded-lg bg-amber-50 p-2"><p className="text-xl font-bold text-amber-800">{preview.sinTelefono}</p><p className="text-xs text-amber-700">sin WhatsApp</p></div>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Así le llega a {preview.items?.[0]?.paciente ?? 'un paciente'}:</p>
                <p className="text-sm bg-[#dcf8c6] text-gray-800 rounded-lg rounded-tr-none p-3 whitespace-pre-wrap">{preview.ejemplo}</p>
              </div>
              {preview.items?.length > 0 && (
                <div className="max-h-48 overflow-y-auto divide-y divide-gray-50 border border-gray-100 rounded-lg">
                  {preview.items.map((i: any) => (
                    <div key={i.appointmentId} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                      <span className="truncate">{i.hora} · {i.paciente}</span>
                      {!i.telefono ? <span className="text-xs text-amber-700 flex-shrink-0">{i.telefonoCargado ? 'Número inválido' : 'Sin WhatsApp'}</span>
                        : i.yaEnviado ? <span className="text-xs text-gray-400 flex-shrink-0">Ya recibió</span>
                        : <span className="text-xs text-green-700 flex-shrink-0">Se envía</span>}
                    </div>
                  ))}
                </div>
              )}
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input type="checkbox" checked={reenviar} onChange={(e) => setReenviar(e.target.checked)} className="rounded" />
                Reenviar también a quienes ya lo recibieron
              </label>
              {estado?.enCurso ? (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-blue-50 text-sm text-blue-800">
                  <Loader2 className="w-4 h-4 animate-spin" /> Enviando… {estado.enviados + estado.fallidos} de {estado.total}
                </div>
              ) : (
                <button onClick={enviarAhora} disabled={runMut.isPending || !aEnviar}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 disabled:opacity-50">
                  <Send className="w-4 h-4" /> Enviar ahora a {aEnviar} paciente{aEnviar !== 1 ? 's' : ''}
                </button>
              )}
              <p className="text-xs text-gray-400">Guardá el mensaje antes de enviar: el envío usa la configuración guardada.</p>
            </>
          )}
        </div>
      </div>

      {/* Historial */}
      <div className="bg-white rounded-xl border border-gray-200">
        <h2 className="flex items-center gap-2 px-5 py-3 border-b border-gray-100 font-semibold text-gray-800"><History className="w-4 h-4 text-gray-400" /> Historial de envíos</h2>
        {!log?.length ? (
          <EmptyState icon={Bell} titulo="Todavía no se enviaron recordatorios" texto="Cuando se envíen (automáticos o con “Enviar ahora”) vas a ver acá a quién le llegó y a quién no." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="bg-gray-50 text-xs text-gray-500 uppercase">
                <th className="text-left px-4 py-2.5">Enviado</th><th className="text-left px-3 py-2.5">Paciente</th>
                <th className="text-left px-3 py-2.5">Turno</th><th className="text-left px-3 py-2.5">Teléfono</th><th className="text-left px-3 py-2.5">Resultado</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {log.map((r) => (
                  <tr key={r.id} title={r.mensaje ?? ''}>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-600">{formatDateTime(r.createdAt)}</td>
                    <td className="px-3 py-2">{r.appointment?.patient ? `${r.appointment.patient.nombre} ${r.appointment.patient.apellido}` : '—'}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-gray-600">{r.appointment?.fechaHora ? formatDateTime(r.appointment.fechaHora) : '—'}</td>
                    <td className="px-3 py-2 text-gray-600">{r.telefono ?? r.appointment?.patient?.telefonoWhatsapp ?? '—'}</td>
                    <td className="px-3 py-2">
                      {r.enviado
                        ? <span className="flex items-center gap-1 text-green-700"><CheckCircle2 className="w-4 h-4" /> Enviado</span>
                        : <span className="flex items-center gap-1 text-red-600"><XCircle className="w-4 h-4" /> {r.errorMensaje || 'Error'}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

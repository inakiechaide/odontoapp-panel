'use client'
import { DateInput, TimeInput } from '@/components/ui/DateTime'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import {
  X, Check, UserX, CalendarX, Loader2, MessageCircle, Send, ExternalLink, AlertTriangle,
  Armchair, Stethoscope, CalendarClock, CircleDollarSign, FileText, Save,
} from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useUIStore } from '@/stores/ui.store'
import { useUpdateAppointmentStatus } from '@/hooks/useAppointments'
import { useDentists, dentistName, useObrasSociales } from '@/hooks/useCatalog'
import {
  cn, formatDateTime, money, STATUS_LABELS, STATUS_COLORS, ATTENDED_STATUSES, FREE_STATUSES, MEDIOS_PAGO,
} from '@/lib/utils'
import { alertasDe } from '@/components/patients/anamnesis'
import { DarTurnoRapido } from './TurnoRapido'
import type { AppointmentStatus } from '@/types'

interface AppointmentDetail {
  id: string
  fechaHora: string
  duracionMin: number
  status: AppointmentStatus
  dentistId: string
  tipoTratamiento: string | null
  motivoConsulta: string | null
  notasInternas: string | null
  canceladoMotivo: string | null
  nroAutorizacion: string | null
  coseguro: string | number | null
  sobreturno?: boolean
  patient?: {
    id: string; nombre: string; apellido: string; telefonoWhatsapp?: string | null
    alergias?: string[]; obraSocial?: string | null; nroAfiliado?: string | null; planObraSocial?: string | null
  }
  dentist?: { user?: { nombre: string; apellido: string } }
  anamnesis?: Record<string, any> | null
  evoluciones?: { id: string; texto: string; fecha: string; authorNombre: string | null }[]
  cobro?: { cargado: number; pagado: number }
}

type Panel = 'main' | 'cancel' | 'ausente' | 'whatsapp' | 'reprogramar' | 'atendido'

function fechaLinda(iso: string) {
  const d = new Date(iso)
  return { fecha: format(d, 'EEEE dd/MM', { locale: es }), hora: format(d, 'HH:mm') }
}

export function AppointmentDetailModal() {
  const { modalData, closeModal, user } = useUIStore()
  const appointmentId = modalData.appointmentId as string
  const qc = useQueryClient()
  const updateStatus = useUpdateAppointmentStatus()
  const { data: dentists } = useDentists()
  const { label: osLabel } = useObrasSociales()
  const puedeEvolucionar = user?.role !== 'RECEPTIONIST'
  const router = useRouter()
  const abrirAtencion = () => { closeModal(); router.push(`/dashboard/atencion/${appointmentId}`) }

  const [panel, setPanel] = useState<Panel>('main')
  const [motivo, setMotivo] = useState('')
  const [waMsg, setWaMsg] = useState('')
  const [busy, setBusy] = useState(false)

  // Notas internas / OS
  const [notas, setNotas] = useState('')
  const [nroAut, setNroAut] = useState('')
  const [coseguro, setCoseguro] = useState('')

  // Reprogramar
  const [rFecha, setRFecha] = useState('')
  const [rHora, setRHora] = useState('')
  const [rDentist, setRDentist] = useState('')
  const [rDur, setRDur] = useState(30)

  // Atendido: evolución + cobro
  const [evolucion, setEvolucion] = useState('')
  const [importe, setImporte] = useState('')
  const [pago, setPago] = useState('')
  const [medio, setMedio] = useState('EFECTIVO')
  const [tipoPago, setTipoPago] = useState('PAGO')

  const { data: appt, isLoading } = useQuery<AppointmentDetail>({
    queryKey: ['appointment', appointmentId],
    queryFn: async () => (await api.get(`/appointments/${appointmentId}`)).data,
    enabled: !!appointmentId,
  })

  useEffect(() => {
    if (!appt) return
    setNotas(appt.notasInternas ?? '')
    setNroAut(appt.nroAutorizacion ?? '')
    setCoseguro(appt.coseguro != null ? String(Number(appt.coseguro)) : '')
    const d = new Date(appt.fechaHora)
    setRFecha(format(d, 'yyyy-MM-dd'))
    setRHora(format(d, 'HH:mm'))
    setRDentist(appt.dentistId)
    setRDur(appt.duracionMin)
    if (appt.coseguro != null && Number(appt.coseguro) > 0) { setPago(String(Number(appt.coseguro))); setTipoPago('COSEGURO') }
  }, [appt])

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['appointment', appointmentId] })
    qc.invalidateQueries({ queryKey: ['agenda'] })
    qc.invalidateQueries({ queryKey: ['appointments'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }

  function marcar(status: AppointmentStatus, motivoTexto?: string, cerrar = true) {
    updateStatus.mutate(
      { id: appointmentId, status, motivo: motivoTexto },
      {
        onSuccess: () => {
          toast.success(`Turno: ${STATUS_LABELS[status]}`)
          refrescar()
          if (cerrar) closeModal(); else setPanel('main')
        },
        onError: () => toast.error('No se pudo actualizar el turno'),
      },
    )
  }

  async function guardarDatos() {
    setBusy(true)
    try {
      await api.put(`/appointments/${appointmentId}`, {
        notasInternas: notas,
        nroAutorizacion: nroAut,
        coseguro: coseguro === '' ? null : Number(coseguro.replace(',', '.')),
      })
      toast.success('Datos del turno guardados')
      refrescar()
    } catch {
      toast.error('No se pudieron guardar los datos')
    } finally {
      setBusy(false)
    }
  }

  async function reprogramar(sobreturno = false): Promise<void> {
    if (!rFecha || !rHora || !rDentist) return void toast.error('Completá fecha, hora y profesional')
    const fechaHora = new Date(`${rFecha}T${rHora}:00`)
    setBusy(true)
    try {
      await api.post(`/appointments/${appointmentId}/reschedule`, {
        fechaHora: fechaHora.toISOString(), dentistId: rDentist, duracionMin: rDur, sobreturno, motivo: motivo || undefined,
      })
      toast.success(`Reprogramado al ${format(fechaHora, "EEEE d/MM 'a las' HH:mm", { locale: es })}`)
      refrescar()
      closeModal()
    } catch (e: any) {
      const msg = e?.response?.data?.message
      if (e?.response?.status === 409 && !sobreturno && (await confirmar({ titulo: msg || 'Ese horario está ocupado', mensaje: '¿Dar el turno igual como sobreturno?', aceptar: 'Dar sobreturno' }))) {
        setBusy(false)
        return reprogramar(true)
      }
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo reprogramar')
    } finally {
      setBusy(false)
    }
  }

  async function terminarAtencion() {
    const imp = Number(importe.replace(',', '.') || 0)
    const pag = Number(pago.replace(',', '.') || 0)
    if (imp < 0 || pag < 0) return toast.error('Revisá los importes')
    setBusy(true)
    try {
      if (evolucion.trim() && appt?.patient) {
        await api.post(`/patients/${appt.patient.id}/evolutions`, { texto: evolucion.trim(), appointmentId })
      }
      if (imp > 0 || pag > 0) {
        await api.post(`/appointments/${appointmentId}/cobro`, {
          importe: imp > 0 ? imp : undefined,
          concepto: appt?.tipoTratamiento || undefined,
          pagos: pag > 0 ? [{ monto: pag, medio, tipo: tipoPago }] : [],
        })
      }
      if (appt && !ATTENDED_STATUSES.includes(appt.status)) {
        await api.put(`/appointments/${appointmentId}/status`, { status: 'COMPLETADO' })
      }
      toast.success('Atención registrada')
      qc.invalidateQueries({ queryKey: ['patient-evolutions'] })
      qc.invalidateQueries({ queryKey: ['patient-account'] })
      refrescar()
      closeModal()
    } catch (e: any) {
      const msg = e?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo registrar la atención')
    } finally {
      setBusy(false)
    }
  }

  function plantillas() {
    if (!appt) return []
    const nombre = appt.patient?.nombre ?? ''
    const { fecha, hora } = fechaLinda(appt.fechaHora)
    return [
      { label: 'Recordatorio', texto: `Hola ${nombre}! Te recordamos tu turno el ${fecha} a las ${hora}. ¿Nos confirmás que podés asistir? 😊` },
      { label: 'Confirmación', texto: `Hola ${nombre}! Tu turno del ${fecha} a las ${hora} quedó confirmado. ¡Te esperamos! 🦷` },
      { label: 'Reprogramar', texto: `Hola ${nombre}, necesitamos reprogramar tu turno del ${fecha}. ¿Qué día te vendría bien?` },
      { label: 'Ya podés pasar', texto: `Hola ${nombre}! Ya podés acercarte al consultorio, te estamos esperando 🙂` },
    ]
  }

  async function enviarWhatsapp() {
    if (!appt?.patient?.telefonoWhatsapp) return toast.error('El paciente no tiene WhatsApp cargado')
    if (!waMsg.trim()) return toast.error('Escribí un mensaje o elegí una plantilla')
    setBusy(true)
    try {
      await api.post('/whatsapp/send', { phone: appt.patient.telefonoWhatsapp, message: waMsg.trim() })
      toast.success('Mensaje enviado por WhatsApp')
      setPanel('main')
      setWaMsg('')
    } catch {
      toast.error('No se pudo enviar el mensaje')
    } finally {
      setBusy(false)
    }
  }

  const alertas = appt ? alertasDe(appt.anamnesis, appt.patient?.alergias) : []
  const activo = appt && !FREE_STATUSES.includes(appt.status) && !ATTENDED_STATUSES.includes(appt.status)
  const tieneOS = !!appt?.patient?.obraSocial && appt.patient.obraSocial !== 'PARTICULAR'
  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'
  const btn = 'flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-60'

  // Próximo paso del recorrido
  const siguiente: { label: string; icon: any; action: () => void } | null = !appt ? null
    : appt.status === 'PENDIENTE' ? { label: 'Confirmar turno', icon: Check, action: () => marcar('CONFIRMADO', undefined, false) }
    : appt.status === 'CONFIRMADO' ? { label: 'Llegó · a sala de espera', icon: Armchair, action: () => marcar('EN_SALA', undefined, false) }
    : appt.status === 'EN_SALA' ? { label: 'Pasar a atención', icon: Stethoscope, action: puedeEvolucionar ? abrirAtencion : () => marcar('EN_CURSO', undefined, false) }
    : appt.status === 'EN_CURSO' ? (puedeEvolucionar
      ? { label: 'Abrir atención', icon: Stethoscope, action: abrirAtencion }
      : { label: 'Terminar atención', icon: Check, action: () => setPanel('atendido') })
    : null

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={closeModal}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h2 className="font-bold text-gray-900">Turno</h2>
          <button onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        {isLoading || !appt ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div>
        ) : (
          <div className="p-5 space-y-4">
            {/* Datos */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-lg font-semibold text-gray-900 truncate">
                  {appt.patient ? `${appt.patient.nombre} ${appt.patient.apellido}` : 'Paciente'}
                </p>
                <p className="text-sm text-gray-500">{formatDateTime(appt.fechaHora)} · {appt.duracionMin} min{appt.sobreturno ? ' · sobreturno' : ''}</p>
                <p className="text-sm text-gray-500">
                  {appt.dentist?.user ? `${appt.dentist.user.nombre} ${appt.dentist.user.apellido}` : ''}
                  {appt.tipoTratamiento ? ` · ${appt.tipoTratamiento}` : ''}
                </p>
                {appt.motivoConsulta && <p className="text-sm text-gray-500">Motivo: {appt.motivoConsulta}</p>}
              </div>
              {appt.patient && (
                <Link href={`/dashboard/pacientes/${appt.patient.id}`} onClick={closeModal}
                  className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-brand-700 border border-brand-200 rounded-lg hover:bg-brand-50">
                  Ver ficha <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full border', STATUS_COLORS[appt.status])}>{STATUS_LABELS[appt.status]}</span>
              {appt.cobro && (appt.cobro.cargado > 0 || appt.cobro.pagado > 0) && (
                <span className="text-xs text-gray-500">Cobro: {money(appt.cobro.pagado)} de {money(appt.cobro.cargado)}</span>
              )}
            </div>

            {alertas.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Alertas clínicas</p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {alertas.map((a) => <span key={a} className="px-2 py-0.5 bg-white border border-red-200 text-red-700 text-xs rounded-full">{a}</span>)}
                </div>
              </div>
            )}

            {appt.canceladoMotivo && (
              <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-2"><span className="font-medium">Observación:</span> {appt.canceladoMotivo}</p>
            )}

            {panel === 'main' && (
              <>
                {siguiente && (
                  <button onClick={siguiente.action} disabled={updateStatus.isPending} className={cn(btn, 'w-full bg-brand-600 text-white hover:bg-brand-700')}>
                    <siguiente.icon className="w-4 h-4" /> {siguiente.label}
                  </button>
                )}

                {activo && puedeEvolucionar && (appt.status === 'PENDIENTE' || appt.status === 'CONFIRMADO') && (
                  <button onClick={abrirAtencion} className={cn(btn, 'w-full border border-brand-200 text-brand-700 hover:bg-brand-50')}>
                    <Stethoscope className="w-4 h-4" /> Atender ahora
                  </button>
                )}
                {activo && (
                  <div className="grid grid-cols-2 gap-2">
                    {(appt.status !== 'EN_CURSO' || puedeEvolucionar) && (
                      <button onClick={() => setPanel('atendido')} className={cn(btn, 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50')}>
                        <Check className="w-4 h-4" /> {appt.status === 'EN_CURSO' ? 'Cierre rápido' : 'Atendido'}
                      </button>
                    )}
                    <button onClick={() => setPanel('reprogramar')} className={cn(btn, 'border border-gray-200 text-gray-700 hover:bg-gray-50')}>
                      <CalendarClock className="w-4 h-4" /> Reprogramar
                    </button>
                    {appt.status !== 'EN_CURSO' && (
                      <>
                        <button onClick={() => { setMotivo(''); setPanel('ausente') }} className={cn(btn, 'border border-gray-300 text-gray-700 hover:bg-gray-100')}>
                          <UserX className="w-4 h-4" /> Ausente
                        </button>
                        <button onClick={() => { setMotivo(''); setPanel('cancel') }} className={cn(btn, 'border border-red-200 text-red-600 hover:bg-red-50')}>
                          <CalendarX className="w-4 h-4" /> Canceló
                        </button>
                      </>
                    )}
                  </div>
                )}

                {!activo && ATTENDED_STATUSES.includes(appt.status) && appt.patient && (
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-sm font-medium text-gray-700 mb-2">Próximo turno</p>
                    <DarTurnoRapido patient={appt.patient} dentistId={appt.dentistId} />
                  </div>
                )}
                {!activo && ATTENDED_STATUSES.includes(appt.status) && (
                  <button onClick={() => setPanel('atendido')} className={cn(btn, 'w-full border border-emerald-200 text-emerald-700 hover:bg-emerald-50')}>
                    <CircleDollarSign className="w-4 h-4" /> Agregar evolución o cobro
                  </button>
                )}

                {appt.evoluciones && appt.evoluciones.length > 0 && (
                  <div className="border-t border-gray-100 pt-3">
                    <p className="text-xs font-medium text-gray-500 mb-1.5">Evolución de este turno</p>
                    {appt.evoluciones.map((e) => (
                      <p key={e.id} className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 rounded-lg p-2 mb-1.5">
                        {e.texto}<span className="block text-xs text-gray-400 mt-1">{e.authorNombre} · {formatDateTime(e.fecha)}</span>
                      </p>
                    ))}
                  </div>
                )}

                {/* Datos administrativos del turno */}
                <div className="border-t border-gray-100 pt-3 space-y-3">
                  {tieneOS && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 mb-1.5">
                        {osLabel(appt.patient?.obraSocial)}{appt.patient?.nroAfiliado ? ` · Afiliado ${appt.patient.nroAfiliado}` : ''}
                        {appt.patient?.planObraSocial ? ` · Plan ${appt.patient.planObraSocial}` : ''}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input value={nroAut} onChange={(e) => setNroAut(e.target.value)} placeholder="Nro de autorización" className={input} />
                        <input value={coseguro} onChange={(e) => setCoseguro(e.target.value)} placeholder="Coseguro $" inputMode="decimal" className={input} />
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1.5">Notas internas (no las ve el paciente)</p>
                    <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} className={cn(input, 'resize-none')}
                      placeholder="Ej: viene con la hija, pedir placa…" />
                  </div>
                  {(notas !== (appt.notasInternas ?? '') || nroAut !== (appt.nroAutorizacion ?? '') ||
                    coseguro !== (appt.coseguro != null ? String(Number(appt.coseguro)) : '')) && (
                    <button onClick={guardarDatos} disabled={busy} className={cn(btn, 'w-full border border-brand-200 text-brand-700 hover:bg-brand-50')}>
                      <Save className="w-4 h-4" /> Guardar cambios
                    </button>
                  )}
                </div>

                <button onClick={() => { setWaMsg(''); setPanel('whatsapp') }} className={cn(btn, 'w-full border border-green-200 text-green-700 hover:bg-green-50')}>
                  <MessageCircle className="w-4 h-4" /> Enviar WhatsApp
                </button>
              </>
            )}

            {(panel === 'cancel' || panel === 'ausente') && (
              <div className="space-y-3 border-t border-gray-100 pt-4">
                <label className="text-sm font-medium text-gray-700 block">
                  {panel === 'cancel' ? 'Motivo de la cancelación (opcional)' : 'Observación (opcional)'}
                </label>
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} className={cn(input, 'resize-none')}
                  placeholder={panel === 'cancel' ? 'Ej: avisó que no puede venir' : 'Ej: no avisó, no responde'} />
                {panel === 'ausente' && (
                  <p className="text-xs text-gray-400">Si el paciente avisó que no venía, usá &quot;Canceló&quot;.</p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => setPanel('main')} className={cn(btn, 'flex-1 text-gray-600 hover:bg-gray-100')}>Volver</button>
                  <button onClick={() => marcar(panel === 'cancel' ? 'CANCELADO' : 'AUSENTE', motivo.trim() || undefined)} disabled={updateStatus.isPending}
                    className={cn(btn, 'flex-1 text-white', panel === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-800 hover:bg-gray-900')}>
                    {panel === 'cancel' ? 'Marcar como canceló' : 'Marcar ausente'}
                  </button>
                </div>
              </div>
            )}

            {panel === 'reprogramar' && (
              <div className="space-y-3 border-t border-gray-100 pt-4">
                <p className="text-sm font-medium text-gray-700">Nueva fecha y hora</p>
                <div className="grid grid-cols-2 gap-2">
                  <DateInput value={rFecha} onChange={(e) => setRFecha(e.target.value)} className={input} />
                  <TimeInput value={rHora} step={300} onChange={(e) => setRHora(e.target.value)} className={input} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={rDentist} onChange={(e) => setRDentist(e.target.value)} className={input}>
                    {dentists?.map((d) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
                  </select>
                  <select value={rDur} onChange={(e) => setRDur(Number(e.target.value))} className={input}>
                    {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d} min</option>)}
                  </select>
                </div>
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" className={input} />
                <p className="text-xs text-gray-400">El turno actual queda como &quot;Reprogramado&quot; en el historial del paciente.</p>
                <div className="flex gap-2">
                  <button onClick={() => setPanel('main')} className={cn(btn, 'flex-1 text-gray-600 hover:bg-gray-100')}>Volver</button>
                  <button onClick={() => reprogramar()} disabled={busy} className={cn(btn, 'flex-1 bg-brand-600 text-white hover:bg-brand-700')}>
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarClock className="w-4 h-4" />} Reprogramar
                  </button>
                </div>
              </div>
            )}

            {panel === 'atendido' && (
              <div className="space-y-4 border-t border-gray-100 pt-4">
                {puedeEvolucionar ? (
                  <div>
                    <label className="text-sm font-medium text-gray-700 flex items-center gap-1.5 mb-1.5"><FileText className="w-4 h-4 text-gray-400" /> Evolución clínica</label>
                    <textarea value={evolucion} onChange={(e) => setEvolucion(e.target.value)} rows={4} className={cn(input, 'resize-none')}
                      placeholder="Qué se hizo, piezas tratadas, materiales, indicaciones, próximo paso…" />
                    <p className="text-xs text-gray-400 mt-1">Queda en la historia clínica con tu nombre y la fecha. No se puede editar después (solo anular).</p>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">La evolución clínica la carga el profesional.</p>
                )}

                <div className="space-y-2">
                  <p className="text-sm font-medium text-gray-700 flex items-center gap-1.5"><CircleDollarSign className="w-4 h-4 text-gray-400" /> Cobro</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">Importe de la prestación</label>
                      <input value={importe} onChange={(e) => setImporte(e.target.value)} inputMode="decimal" placeholder="$ 0" className={input} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Paga ahora</label>
                      <input value={pago} onChange={(e) => setPago(e.target.value)} inputMode="decimal" placeholder="$ 0" className={input} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={tipoPago} onChange={(e) => setTipoPago(e.target.value)} className={input}>
                      <option value="PAGO">Pago</option>
                      <option value="SENA">Seña</option>
                      <option value="COSEGURO">Coseguro</option>
                    </select>
                    <select value={medio} onChange={(e) => setMedio(e.target.value)} className={input}>
                      {Object.entries(MEDIOS_PAGO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                  {Number(importe || 0) > Number(pago || 0) && (
                    <p className="text-xs text-amber-700">Quedan {money(Number(importe.replace(',', '.')) - Number(pago.replace(',', '.') || 0))} en la cuenta corriente del paciente.</p>
                  )}
                  <p className="text-xs text-gray-400">Si es por presupuesto ya aceptado, dejá el importe vacío y cargá solo el pago.</p>
                </div>

                <div className="flex gap-2">
                  <button onClick={() => setPanel('main')} className={cn(btn, 'flex-1 text-gray-600 hover:bg-gray-100')}>Volver</button>
                  <button onClick={terminarAtencion} disabled={busy} className={cn(btn, 'flex-1 bg-emerald-600 text-white hover:bg-emerald-700')}>
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {ATTENDED_STATUSES.includes(appt.status) ? 'Guardar' : 'Guardar y marcar atendido'}
                  </button>
                </div>
              </div>
            )}

            {panel === 'whatsapp' && (
              <div className="space-y-3 border-t border-gray-100 pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-gray-700">Mensaje por WhatsApp</label>
                  {appt.patient?.telefonoWhatsapp
                    ? <span className="text-xs text-gray-400">{appt.patient.telefonoWhatsapp}</span>
                    : <span className="text-xs text-red-500">Sin WhatsApp cargado</span>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {plantillas().map((p) => (
                    <button key={p.label} type="button" onClick={() => setWaMsg(p.texto)}
                      className="px-2.5 py-1 rounded-full border border-gray-200 text-xs text-gray-600 hover:border-green-300 hover:bg-green-50 hover:text-green-700">
                      {p.label}
                    </button>
                  ))}
                </div>
                <textarea value={waMsg} onChange={(e) => setWaMsg(e.target.value)} rows={4} className={cn(input, 'resize-none')} placeholder="Elegí una plantilla o escribí un mensaje…" />
                <div className="flex gap-2">
                  <button onClick={() => setPanel('main')} className={cn(btn, 'flex-1 text-gray-600 hover:bg-gray-100')}>Volver</button>
                  <button onClick={enviarWhatsapp} disabled={busy || !appt.patient?.telefonoWhatsapp} className={cn(btn, 'flex-1 bg-green-600 text-white hover:bg-green-700')}>
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Enviar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

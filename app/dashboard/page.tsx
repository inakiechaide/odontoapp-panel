'use client'
import { PedidosOnline } from '@/components/agenda/PedidosOnline'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import {
  Calendar, Package, MessageSquare, AlertTriangle, Clock, TrendingUp, Users, FileText,
  Percent, UserX, Wallet, Armchair, Send, Check, Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import { enviarWhatsApp, whatsappConectado } from '@/lib/whatsapp'
import api from '@/lib/api'
import { cn, formatTime, money, STATUS_COLORS, STATUS_LABELS } from '@/lib/utils'
import { useLowStockAlerts } from '@/hooks/useData'
import { useDentists, dentistName, useClinic } from '@/hooks/useCatalog'
import { useUIStore } from '@/stores/ui.store'

const DASH_DENTIST_KEY = 'odontoapp_dashboard_dentist'

function Kpi({ title, value, sub, icon: Icon, color, onClick, href }: {
  title: string; value: string | number; sub?: string; icon: React.ElementType; color: string; onClick?: () => void; href?: string
}) {
  const body = (
    <div className={cn('bg-white rounded-xl border border-gray-200 p-3 sm:p-4 h-full transition-shadow', (onClick || href) && 'hover:shadow-sm hover:border-gray-300 cursor-pointer')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-gray-500">{title}</p>
          <p className="text-lg sm:text-xl font-bold text-gray-900 mt-0.5 whitespace-nowrap tracking-tight">{value}</p>
          {sub && <p className="text-xs text-gray-400 mt-0.5 truncate">{sub}</p>}
        </div>
        <div className={cn('p-2 rounded-lg flex-shrink-0 hidden sm:block', color)}><Icon className="w-4 h-4" /></div>
      </div>
    </div>
  )
  if (href) return <Link href={href}>{body}</Link>
  if (onClick) return <button onClick={onClick} className="text-left">{body}</button>
  return body
}

export default function DashboardPage() {
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const openModal = useUIStore((s) => s.openModal)
  const esDentista = user?.role === 'DENTIST'
  const { data: dentists } = useDentists()
  const { data: clinic } = useClinic()
  const [dentistId, setDentistId] = useState('')
  const [enviando, setEnviando] = useState<string | null>(null)

  useEffect(() => {
    try { setDentistId(localStorage.getItem(DASH_DENTIST_KEY) || '') } catch { /* */ }
  }, [])
  const elegir = (v: string) => {
    setDentistId(v)
    try { v ? localStorage.setItem(DASH_DENTIST_KEY, v) : localStorage.removeItem(DASH_DENTIST_KEY) } catch { /* */ }
  }

  const { data, isLoading } = useQuery<any>({
    queryKey: ['dashboard', dentistId],
    queryFn: async () => (await api.get('/stats/dashboard', { params: { dentistId: dentistId || undefined } })).data,
    refetchInterval: 60_000,
  })
  const { data: lowStock } = useLowStockAlerts()
  const { data: conversations } = useQuery({
    queryKey: ['conversations', 'inbox-count'],
    queryFn: async () => (await api.get('/conversations', { params: { status: 'HUMANO', limit: 1 } })).data,
    refetchInterval: 15_000,
  })

  const ind = data?.indicadores ?? {}
  const hoy: any[] = data?.hoy ?? []
  const sinConfirmar: any[] = data?.sinConfirmar ?? []
  const sala: any[] = data?.salaEspera ?? []
  const humanConversations = conversations?.meta?.total ?? 0

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['agenda'] })
  }

  async function cambiarEstado(id: string, status: string) {
    try {
      await api.put(`/appointments/${id}/status`, { status })
      toast.success(`Turno: ${(STATUS_LABELS as any)[status]}`)
      refrescar()
    } catch {
      toast.error('No se pudo actualizar')
    }
  }

  const mensajeConfirmacion = (a: any) => {
    const lugar = clinic?.nombre ? ` en ${clinic.nombre}` : ''
    return `Hola ${a.patient.nombre}! Te recordamos tu turno${lugar} el ${format(new Date(a.fechaHora), "EEEE d/MM 'a las' HH:mm", { locale: es })} hs. ¿Nos confirmás que venís? Respondé SI para confirmar o avisanos si no podés. 🦷`
  }

  async function pedirConfirmacion(a: any) {
    if (!a.patient?.telefonoWhatsapp) return toast.error('El paciente no tiene WhatsApp cargado')
    setEnviando(a.id)
    await enviarWhatsApp(a.patient.telefonoWhatsapp, mensajeConfirmacion(a), { exito: `Pedido de confirmación enviado a ${a.patient.nombre}` })
    setEnviando(null)
  }

  async function pedirATodos() {
    const con = sinConfirmar.filter((a) => a.patient?.telefonoWhatsapp)
    if (!con.length) return toast.error('Ninguno tiene WhatsApp cargado')
    if (!(await confirmar({ titulo: `¿Pedir confirmación a ${con.length} paciente${con.length > 1 ? 's' : ''}?`, mensaje: 'Se mandan por WhatsApp de a uno, con unos segundos de pausa entre cada uno.', aceptar: 'Enviar' }))) return
    setEnviando('todos')
    if (!(await whatsappConectado())) { setEnviando(null); return toast.error('No se envió nada: WhatsApp no está conectado', { description: 'Conectalo en Configuración y volvé a intentar.' }) }
    let ok = 0
    for (let i = 0; i < con.length; i++) {
      const a = con[i]
      if (i > 0) await new Promise((r) => setTimeout(r, 3000 + Math.random() * 3000))
      if ((await enviarWhatsApp(a.patient.telefonoWhatsapp, mensajeConfirmacion(a), { silencioso: true })) === 'enviado') ok++
    }
    setEnviando(null)
    if (ok === con.length) toast.success(`Pedidos enviados: ${ok} de ${con.length}`)
    else if (ok) toast.warning(`Se enviaron ${ok} de ${con.length}. Los demás no salieron (revisá que WhatsApp siga conectado).`)
    else toast.error('No se envió ninguno: revisá que WhatsApp esté conectado')
  }

  const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}%`)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Inicio</h1>
          <p className="text-sm text-gray-500 first-letter:uppercase">{format(new Date(), "EEEE d 'de' MMMM yyyy", { locale: es })}</p>
        </div>
        {!esDentista && (dentists?.length ?? 0) > 1 && (
          <select value={dentistId} onChange={(e) => elegir(e.target.value)} aria-label="Profesional"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">Todos los profesionales</option>
            {dentists?.map((d) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
          </select>
        )}
      </div>

      <PedidosOnline />

      {/* Indicadores */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Kpi title="Turnos hoy" value={isLoading ? '…' : ind.turnosHoy ?? 0} sub={`${ind.confirmadosHoy ?? 0} confirmados`} icon={Calendar} color="bg-blue-50 text-blue-600" href="/dashboard/agenda" />
        <Kpi title="Sin confirmar (3 días)" value={sinConfirmar.length} sub="Pedir confirmación" icon={Clock} color="bg-amber-50 text-amber-600"
          onClick={() => document.getElementById('sin-confirmar')?.scrollIntoView({ behavior: 'smooth' })} />
        <Kpi title="Ocupación de hoy" value={pct(ind.ocupacionHoy)} sub="Minutos con turno / horario" icon={Percent} color="bg-indigo-50 text-indigo-600" href="/dashboard/agenda" />
        <Kpi title="Ausentismo (30 días)" value={pct(ind.ausentismo30d)} sub="Ausentes sobre turnos" icon={UserX} color="bg-rose-50 text-rose-600" />
        <Kpi title="Ingresos de hoy" value={money(ind.ingresosHoy ?? 0)} sub="Ver caja" icon={Wallet} color="bg-emerald-50 text-emerald-600" href="/dashboard/caja" />
        <Kpi title="Ingresos del mes" value={money(ind.ingresosMes ?? 0)} icon={TrendingUp} color="bg-emerald-50 text-emerald-600" href="/dashboard/caja" />
        <Kpi title="Pacientes nuevos (mes)" value={ind.pacientesNuevosMes ?? 0} icon={Users} color="bg-sky-50 text-sky-600" href="/dashboard/pacientes" />
        <Kpi title="Presupuestos sin aceptar" value={ind.presupuestosPendientes ?? 0} icon={FileText} color="bg-orange-50 text-orange-600" href="/dashboard/pacientes" />
        <Kpi title="WhatsApp" value={humanConversations} sub="Requieren atención" icon={MessageSquare} color="bg-green-50 text-green-600" href="/dashboard/inbox" />
        <Kpi title="Stock bajo" value={lowStock?.length ?? 0} sub="Insumos críticos" icon={Package} color="bg-red-50 text-red-600" href="/dashboard/inventario" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Sala de espera */}
        <div className="bg-white rounded-xl border border-gray-200">
          <div className="flex items-center gap-2 p-4 border-b border-gray-100">
            <Armchair className="w-4 h-4 text-violet-600" />
            <h2 className="font-semibold text-gray-900">Sala de espera y en atención</h2>
          </div>
          {sala.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-400">Nadie esperando</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {sala.map((a) => (
                <div key={a.id} className="flex items-center gap-3 p-3">
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => openModal('appointment-detail', { appointmentId: a.id })}>
                    <p className="text-sm font-medium text-gray-900 truncate">{a.patient.nombre} {a.patient.apellido}</p>
                    <p className="text-xs text-gray-400">{formatTime(a.fechaHora)} · {a.dentist.user.nombre} {a.dentist.user.apellido}</p>
                  </div>
                  {user?.role !== 'RECEPTIONIST' && (a.status === 'EN_SALA' || a.status === 'EN_CURSO') ? (
                    <Link href={`/dashboard/atencion/${a.id}`} className="px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium">
                      {a.status === 'EN_SALA' ? 'Atender' : 'Abrir atención'}
                    </Link>
                  ) : a.status === 'EN_SALA' ? (
                    <button onClick={() => cambiarEstado(a.id, 'EN_CURSO')} className="px-2.5 py-1.5 text-xs bg-brand-600 text-white rounded-lg hover:bg-brand-700">Pasar</button>
                  ) : (
                    <span className={cn('px-2 py-1 rounded-full text-xs font-medium border', STATUS_COLORS[a.status as keyof typeof STATUS_COLORS])}>{(STATUS_LABELS as any)[a.status]}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sin confirmar */}
        <div id="sin-confirmar" className="bg-white rounded-xl border border-gray-200 xl:col-span-2">
          <div className="flex items-center justify-between gap-2 p-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Sin confirmar · hoy y próximos 2 días</h2>
            {sinConfirmar.length > 0 && (
              <button onClick={pedirATodos} disabled={!!enviando} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-green-200 text-green-700 rounded-lg hover:bg-green-50 disabled:opacity-60">
                {enviando === 'todos' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Pedir confirmación a todos
              </button>
            )}
          </div>
          {sinConfirmar.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-400">Todos los turnos próximos están confirmados</p>
          ) : (
            <div className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
              {sinConfirmar.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-3 p-3">
                  <div className="w-24 flex-shrink-0 text-sm">
                    <p className="font-semibold text-gray-900 capitalize">{format(new Date(a.fechaHora), 'EEE d/MM', { locale: es })}</p>
                    <p className="text-xs text-gray-500">{formatTime(a.fechaHora)}</p>
                  </div>
                  <div className="flex-1 min-w-[140px] cursor-pointer" onClick={() => openModal('appointment-detail', { appointmentId: a.id })}>
                    <p className="text-sm font-medium text-gray-900 truncate">{a.patient.nombre} {a.patient.apellido}</p>
                    <p className="text-xs text-gray-400 truncate">{a.patient.telefonoWhatsapp || 'Sin WhatsApp'} · {a.dentist.user.nombre} {a.dentist.user.apellido}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => pedirConfirmacion(a)} disabled={!a.patient.telefonoWhatsapp || !!enviando}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-green-200 text-green-700 rounded-lg hover:bg-green-50 disabled:opacity-40">
                      {enviando === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Pedir
                    </button>
                    <button onClick={() => cambiarEstado(a.id, 'CONFIRMADO')} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50">
                      <Check className="w-3.5 h-3.5" /> Confirmó
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Agenda de hoy */}
      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Agenda de hoy</h2>
          <Link href="/dashboard/agenda" className="text-sm text-brand-600 hover:underline">Ver agenda completa →</Link>
        </div>
        {hoy.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p>No hay turnos para hoy</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {hoy.map((appt) => (
              <button key={appt.id} onClick={() => openModal('appointment-detail', { appointmentId: appt.id })}
                className="w-full flex items-center gap-4 p-3.5 hover:bg-gray-50 text-left">
                <div className="text-center w-14 flex-shrink-0">
                  <p className="text-sm font-bold text-gray-900">{formatTime(appt.fechaHora)}</p>
                  <p className="text-xs text-gray-400">{appt.duracionMin}min</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate flex items-center gap-1.5">
                    {appt.patient.nombre} {appt.patient.apellido}
                    {appt.patient.alergias?.length > 0 && <AlertTriangle className="w-3.5 h-3.5 text-red-500" aria-label="Tiene alergias" />}
                  </p>
                  <p className="text-xs text-gray-400 truncate">{appt.tipoTratamiento || 'Consulta'} · {appt.dentist.user.nombre} {appt.dentist.user.apellido}</p>
                </div>
                <span className={cn('px-2 py-1 rounded-full text-xs font-medium border flex-shrink-0', STATUS_COLORS[appt.status as keyof typeof STATUS_COLORS])}>
                  {(STATUS_LABELS as any)[appt.status] ?? appt.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {(lowStock?.length ?? 0) > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h2 className="font-semibold text-red-800">Insumos con stock bajo</h2>
          </div>
          <div className="space-y-2">
            {lowStock!.slice(0, 4).map((item) => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <span className="text-red-700">{item.nombre}</span>
                <span className="text-red-600 font-medium">{Number(item.stockActual).toFixed(1)} / mín {Number(item.stockMinimo).toFixed(1)} {item.unidadMedida}</span>
              </div>
            ))}
          </div>
          <Link href="/dashboard/inventario" className="mt-3 inline-block text-sm text-red-600 underline">Ver inventario completo</Link>
        </div>
      )}
    </div>
  )
}

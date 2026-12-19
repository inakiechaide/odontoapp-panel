'use client'

// Pedidos de turno por internet que esperan aprobación
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { dentistName } from '@/hooks/useCatalog'
import { abrirWhatsApp, waLink } from '@/lib/utils'
import { pedirTexto } from '@/components/ui/dialogs'

const fecha = (iso: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

export function PedidosOnline() {
  const qc = useQueryClient()
  const { data } = useQuery<any[]>({ queryKey: ['reservas-pendientes'], queryFn: async () => (await api.get('/reservas-online/pendientes')).data, refetchInterval: 120_000 })
  if (!data?.length) return null
  const refrescar = () => { qc.invalidateQueries({ queryKey: ['reservas-pendientes'] }); qc.invalidateQueries({ queryKey: ['agenda'] }) }

  async function aprobar(a: any) {
    // Si el WhatsApp del consultorio no está conectado, se abre WhatsApp con el mensaje listo para mandarlo a mano
    try {
      await abrirWhatsApp(async () => {
        const r = (await api.post(`/reservas-online/${a.id}/aprobar`)).data
        refrescar()
        if (r.avisado) { toast.success('Turno confirmado. Le avisamos por WhatsApp.'); return null }
        toast.success('Turno confirmado. Mandale el aviso desde WhatsApp.')
        return waLink(r.telefono, r.mensaje)
      })
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo confirmar') }
  }
  async function rechazar(a: any) {
    const motivo = await pedirTexto({ titulo: 'No aprobar el pedido', mensaje: 'El horario queda libre y le avisamos por WhatsApp.', etiqueta: 'Mensaje para el paciente (opcional)', placeholder: 'Ej: ese día no atendemos primeras consultas', aceptar: 'No aprobar', peligro: true })
    if (motivo === null) return
    try {
      await abrirWhatsApp(async () => {
        const r = (await api.post(`/reservas-online/${a.id}/rechazar`, { motivo })).data
        refrescar()
        return r.avisado ? null : waLink(r.telefono, r.mensaje)
      })
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo rechazar') }
  }

  return (
    <div className="bg-amber-50/70 border border-amber-200 rounded-xl">
      <p className="px-4 pt-3 pb-2 text-sm font-semibold text-amber-900 flex items-center gap-2"><Globe className="w-4 h-4" /> {data.length} pedido{data.length > 1 ? 's' : ''} de turno por internet para aprobar</p>
      <ul className="divide-y divide-amber-100">
        {data.map((a) => (
          <li key={a.id} className="px-4 py-2.5 flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px]">
              <Link href={`/dashboard/pacientes/${a.patient?.id}`} className="text-sm font-medium text-gray-900 hover:underline">{a.patient?.apellido}, {a.patient?.nombre}</Link>
              <p className="text-xs text-gray-600 first-letter:uppercase">{fecha(a.fechaHora)} · {dentistName(a.dentist)}{a.sede ? ` · ${a.sede.nombre}` : ''}{a.motivoConsulta ? ` · ${a.motivoConsulta}` : ''}</p>
            </div>
            <button onClick={() => aprobar(a)} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"><Check className="w-4 h-4" /> Confirmar</button>
            <button onClick={() => rechazar(a)} className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 bg-white text-gray-700 text-sm rounded-lg hover:bg-gray-50"><X className="w-4 h-4" /> No</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

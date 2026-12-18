'use client'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { DateInput } from '@/components/ui/DateTime'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format, subDays } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Wallet, Ban, Printer } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatTime, money, MEDIOS_PAGO, TIPOS_MOVIMIENTO, ymd } from '@/lib/utils'

// Caja diaria: lo que entró en el día, por medio de pago
export default function CajaPage() {
  const qc = useQueryClient()
  const [fecha, setFecha] = useState(() => new Date())
  const dia = ymd(fecha)

  const { data, isLoading } = useQuery<any>({
    queryKey: ['caja', dia],
    queryFn: async () => (await api.get('/caja', { params: { date: dia } })).data,
  })

  async function anular(m: any) {
    const motivo = await pedirTexto({ titulo: `Anular ${TIPOS_MOVIMIENTO[m.tipo]?.toLowerCase()} de ${money(m.monto)}`, mensaje: `${m.patient?.nombre ?? ''} ${m.patient?.apellido ?? ''}`.trim(), etiqueta: 'Motivo (queda registrado)', obligatorio: true, aceptar: 'Anular', peligro: true })
    if (!motivo?.trim()) return
    try {
      await api.post(`/account/movements/${m.id}/anular`, { motivo: motivo.trim() })
      toast.success('Movimiento anulado')
      qc.invalidateQueries({ queryKey: ['caja', dia] })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo anular')
    }
  }

  const movs: any[] = data?.movimientos ?? []
  const ingresos = movs.filter((m) => m.tipo !== 'CARGO')
  const porMedio: Record<string, number> = data?.porMedio ?? {}

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Caja</h1>
        <div className="flex items-center gap-2 print:hidden">
          <button onClick={() => setFecha(subDays(fecha, 1))} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Día anterior"><ChevronLeft className="w-5 h-5" /></button>
          <DateInput value={dia} onChange={(e) => e.target.value && setFecha(new Date(`${e.target.value}T12:00:00`))}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          <button onClick={() => setFecha(addDays(fecha, 1))} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Día siguiente"><ChevronRight className="w-5 h-5" /></button>
          <button onClick={() => setFecha(new Date())} className="px-3 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded-full">Hoy</button>
          <button onClick={() => window.print()} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50" title="Imprimir"><Printer className="w-4 h-4" /></button>
        </div>
      </div>
      <p className="text-sm text-gray-500 first-letter:uppercase">{format(fecha, "EEEE d 'de' MMMM yyyy", { locale: es })}</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2 md:col-span-1 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <p className="text-sm text-emerald-800">Total ingresado</p>
          <p className="text-2xl font-bold text-emerald-900">{money(data?.totalIngresos ?? 0)}</p>
        </div>
        {Object.keys(MEDIOS_PAGO).filter((k) => porMedio[k]).map((k) => (
          <div key={k} className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-sm text-gray-500">{MEDIOS_PAGO[k]}</p>
            <p className="text-xl font-semibold text-gray-900">{money(porMedio[k])}</p>
          </div>
        ))}
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm text-gray-500">Prestaciones cargadas</p>
          <p className="text-xl font-semibold text-gray-900">{money(data?.totalCargos ?? 0)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        {isLoading ? <SkeletonRows rows={4} /> : movs.length === 0 ? (
          <p className="p-8 text-center text-gray-400">No hubo movimientos este día</p>
        ) : (
          <table className="w-full text-sm min-w-[680px]">
            <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500 uppercase">
              <th className="text-left px-4 py-2.5">Hora</th><th className="text-left px-3 py-2.5">Paciente</th>
              <th className="text-left px-3 py-2.5">Tipo</th><th className="text-left px-3 py-2.5">Concepto</th>
              <th className="text-left px-3 py-2.5">Medio</th><th className="text-right px-3 py-2.5">Monto</th><th className="w-10 print:hidden" />
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {movs.map((m) => (
                <tr key={m.id} className={cn(m.anulado && 'opacity-50', m.tipo === 'CARGO' && 'text-gray-500')}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatTime(m.fecha)}</td>
                  <td className="px-3 py-2.5"><Link href={`/dashboard/pacientes/${m.patient?.id}`} className="hover:underline">{m.patient?.apellido}, {m.patient?.nombre}</Link></td>
                  <td className="px-3 py-2.5">{TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo}{m.anulado && <span className="ml-1 text-xs text-red-600">(anulado)</span>}</td>
                  <td className="px-3 py-2.5 text-gray-600">{m.concepto || '—'}</td>
                  <td className="px-3 py-2.5 text-gray-600">{m.medio ? MEDIOS_PAGO[m.medio] ?? m.medio : '—'}</td>
                  <td className={cn('px-3 py-2.5 text-right font-medium', m.anulado && 'line-through', m.tipo !== 'CARGO' && 'text-emerald-700')}>{money(m.monto)}</td>
                  <td className="px-2 py-2.5 print:hidden">{!m.anulado && <button onClick={() => anular(m)} title="Anular" className="text-gray-300 hover:text-red-600"><Ban className="w-4 h-4" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-gray-400">
        {ingresos.length} ingreso{ingresos.length !== 1 ? 's' : ''}. Los cargos (prestaciones) suman a la deuda del paciente y no son dinero cobrado. Los cobros se registran al terminar un turno o desde la ficha del paciente.
      </p>
    </div>
  )
}

'use client'
import { SkeletonBlock } from '@/components/ui/Skeleton'

// Presupuesto listo para imprimir o "Guardar como PDF" desde el navegador
import { useEffect } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Printer, MessageCircle } from 'lucide-react'
import api from '@/lib/api'
import { formatDate, money, waLink } from '@/lib/utils'
import { useClinic, useObrasSociales } from '@/hooks/useCatalog'

export default function ImprimirPresupuestoPage() {
  const { id } = useParams<{ id: string }>()
  const { data: b, isLoading, isError } = useQuery<any>({
    queryKey: ['budget', id],
    queryFn: async () => (await api.get(`/budgets/${id}`)).data,
    enabled: !!id,
  })
  const { data: clinic } = useClinic()
  const { label: osLabel } = useObrasSociales()

  useEffect(() => {
    if (b) document.title = `Presupuesto ${b.numero} - ${b.patient?.apellido ?? ''}`
  }, [b])

  if (isLoading) return <div className="p-8"><SkeletonBlock lines={8} /></div>
  if (isError || !b) return <p className="p-8 text-center text-gray-500">No se pudo cargar el presupuesto. Iniciá sesión en el panel y volvé a abrirlo.</p>

  const total = Number(b.total)
  const wa = waLink(b.patient?.telefonoWhatsapp,
    `Hola ${b.patient?.nombre}! Te paso el presupuesto N° ${b.numero} por ${money(total)}${b.cuotas > 1 ? ` (${b.cuotas} cuotas de ${money(total / b.cuotas)})` : ''}. Cualquier duda, consultanos.`)

  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-8 print:py-0">
      <div className="max-w-3xl mx-auto mb-4 flex justify-end gap-2 px-4 print:hidden">
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-4 py-2 border border-green-300 text-green-700 bg-white rounded-lg text-sm hover:bg-green-50">
            <MessageCircle className="w-4 h-4" /> Enviar aviso por WhatsApp
          </a>
        )}
        <button onClick={() => window.print()} className="flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm hover:bg-gray-800">
          <Printer className="w-4 h-4" /> Imprimir / Guardar PDF
        </button>
      </div>

      <div className="max-w-3xl mx-auto bg-white shadow print:shadow-none p-10 print:p-0 text-gray-900">
        <header className="flex items-start justify-between gap-6 border-b border-gray-300 pb-5">
          <div className="flex items-start gap-3">
            {clinic?.logoUrl && <img src={clinic.logoUrl} alt="" className="h-14 w-auto object-contain" />}
            <div>
              <p className="text-xl font-bold">{clinic?.nombre || 'Consultorio odontológico'}</p>
              {clinic?.direccion && <p className="text-sm text-gray-600">{clinic.direccion}{clinic.localidad ? `, ${clinic.localidad}` : ''}</p>}
              <p className="text-sm text-gray-600">{[clinic?.telefono, clinic?.email].filter(Boolean).join(' · ')}</p>
              {clinic?.cuit && <p className="text-sm text-gray-600">CUIT {clinic.cuit}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm uppercase tracking-wide text-gray-500">Presupuesto</p>
            <p className="text-2xl font-bold">N° {String(b.numero).padStart(5, '0')}</p>
            <p className="text-sm text-gray-600">Fecha: {formatDate(b.createdAt)}</p>
            {b.validoHasta && <p className="text-sm text-gray-600">Válido hasta: {formatDate(b.validoHasta.slice(0, 10))}</p>}
          </div>
        </header>

        <section className="py-5 text-sm grid grid-cols-2 gap-2">
          <p><span className="text-gray-500">Paciente:</span> <b>{b.patient?.apellido}, {b.patient?.nombre}</b></p>
          {b.patient?.dni && <p><span className="text-gray-500">DNI:</span> {b.patient.dni}</p>}
          <p><span className="text-gray-500">Cobertura:</span> {osLabel(b.patient?.obraSocial)}{b.patient?.nroAfiliado ? ` · Afiliado ${b.patient.nroAfiliado}` : ''}</p>
        </section>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-gray-300 text-left">
              <th className="py-2">Prestación</th><th className="py-2">Piezas</th>
              <th className="py-2 text-right">Cant.</th><th className="py-2 text-right">Precio unit.</th><th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {b.items.map((i: any) => (
              <tr key={i.id} className="border-b border-gray-100">
                <td className="py-2">{i.descripcion}</td>
                <td className="py-2">{i.dientes?.length ? i.dientes.join(', ') : '—'}</td>
                <td className="py-2 text-right">{i.cantidad}</td>
                <td className="py-2 text-right">{money(i.precioUnitario)}</td>
                <td className="py-2 text-right">{money(i.subtotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {Number(b.descuento ?? 0) > 0 && (
              <>
                <tr><td colSpan={4} className="pt-4 text-right text-gray-600">Subtotal</td><td className="pt-4 text-right">{money(total + Number(b.descuento))}</td></tr>
                <tr><td colSpan={4} className="text-right text-gray-600">Descuento</td><td className="text-right">− {money(b.descuento)}</td></tr>
              </>
            )}
            <tr>
              <td colSpan={4} className="pt-4 text-right font-semibold">Total</td>
              <td className="pt-4 text-right text-lg font-bold">{money(total)}</td>
            </tr>
            {b.cuotas > 1 && (
              <tr><td colSpan={5} className="text-right text-sm text-gray-600">{b.cuotas} cuotas de {money(total / b.cuotas)}</td></tr>
            )}
          </tfoot>
        </table>

        {(b.formaPago || b.notas) && (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {b.formaPago && <div><p className="text-xs uppercase tracking-wide text-gray-500 mb-0.5">Forma de pago</p><p className="text-gray-800 whitespace-pre-wrap">{b.formaPago}</p></div>}
            {b.notas && <div><p className="text-xs uppercase tracking-wide text-gray-500 mb-0.5">Notas</p><p className="text-gray-800 whitespace-pre-wrap">{b.notas}</p></div>}
          </div>
        )}
        {b.condiciones && (
          <div className="mt-5 text-xs text-gray-600"><p className="uppercase tracking-wide text-gray-500 mb-0.5">Condiciones</p><p className="whitespace-pre-wrap leading-relaxed">{b.condiciones}</p></div>
        )}
        {b.estado === 'ACEPTADO' && b.aceptadoAt && (
          <p className="mt-5 text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2 print:bg-white">
            Aceptado{b.aceptadoPor ? ` por ${b.aceptadoPor}` : ''}{b.aceptadoDni ? ` (DNI ${b.aceptadoDni})` : ''} el {formatDate(b.aceptadoAt)}{b.aceptadoCanal === 'ENLACE' ? ', desde el enlace enviado al paciente' : ''}.
          </p>
        )}

        <div className="mt-16 grid grid-cols-2 gap-10 text-sm text-center">
          <div className="border-t border-gray-400 pt-2">Firma y aclaración del paciente</div>
          <div className="border-t border-gray-400 pt-2">Firma y sello del profesional</div>
        </div>

      </div>
    </div>
  )
}

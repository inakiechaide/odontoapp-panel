'use client'

// Odontograma listo para imprimir o guardar en PDF (actual o una versión anterior)
import { useEffect } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { edad, formatDate, formatDateTime } from '@/lib/utils'
import { usePatient } from '@/hooks/useData'
import { Odontogram, type OdontogramMark } from '@/components/odontogram/Odontogram'
import { diffOdontograma } from '@/components/patients/OdontogramaTab'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { BarraImprimir, Hoja, Membrete, Papel } from '@/components/print/Membrete'

export default function ImprimirOdontogramaPage() {
  const { id } = useParams<{ id: string }>()
  const version = useSearchParams().get('version')
  const { data: p } = usePatient(id)
  const { data: actual } = useQuery<OdontogramMark[]>({ queryKey: ['odontogram', id], queryFn: async () => (await api.get(`/patients/${id}/odontogram`)).data ?? [] })
  const { data: hist } = useQuery<any[]>({ queryKey: ['odontogram-history', id], queryFn: async () => (await api.get(`/patients/${id}/odontogram/history`)).data ?? [], enabled: !!version })
  const snap = version ? hist?.find((h) => h.id === version) : null
  const marks = version ? snap?.marks : actual
  useEffect(() => { if (p) document.title = `Odontograma - ${p.apellido} ${p.nombre}` }, [p])

  if (!p || !marks) return <div className="p-8"><SkeletonBlock lines={8} /></div>
  const e = edad((p as any).fechaNacimiento)
  return (
    <Hoja>
      <BarraImprimir />
      <Papel>
        <Membrete titulo="Odontograma" subtitulo={<p className="text-sm text-gray-600">{snap ? `Versión del ${formatDateTime(snap.createdAt)}` : `Al ${formatDate(new Date().toISOString())}`}</p>} />
        <section className="py-4 text-sm grid grid-cols-2 gap-1">
          <p><span className="text-gray-500">Paciente:</span> <b>{p.apellido}, {p.nombre}</b></p>
          {(p as any).dni && <p><span className="text-gray-500">DNI:</span> {(p as any).dni}</p>}
          {e != null && <p><span className="text-gray-500">Edad:</span> {e} años</p>}
        </section>
        <div className="odo-print [&_button]:hidden [&_details]:hidden" style={{ zoom: 0.78 }}><Odontogram value={marks} readOnly /></div>
        <p className="mt-4 text-xs text-gray-500">Rojo: existente o realizado. Azul: a realizar.</p>
        {marks.length > 0 && (
          <section className="mt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 border-b border-gray-200 pb-1 mb-2">Detalle por pieza</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
              {diffOdontograma([], marks).map((d, i) => <li key={i}><b className="font-mono">{d.diente}</b> · {d.texto}</li>)}
            </ul>
          </section>
        )}
        <div className="mt-14 grid grid-cols-2 gap-10 text-sm text-center">
          <div />
          <div className="border-t border-gray-400 pt-2">Firma y sello del profesional</div>
        </div>
      </Papel>
    </Hoja>
  )
}

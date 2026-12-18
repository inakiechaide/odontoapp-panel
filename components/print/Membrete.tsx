'use client'

// Encabezado común de los documentos para imprimir (logo y datos del consultorio)
import { Printer } from 'lucide-react'
import { useClinic } from '@/hooks/useCatalog'

export function BarraImprimir({ children }: { children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl mx-auto mb-4 flex justify-end gap-2 px-4 print:hidden">
      {children}
      <button onClick={() => window.print()} className="flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm hover:bg-gray-800">
        <Printer className="w-4 h-4" /> Imprimir / Guardar PDF
      </button>
    </div>
  )
}

export function Membrete({ titulo, subtitulo }: { titulo: string; subtitulo?: React.ReactNode }) {
  const { data: clinic } = useClinic()
  return (
    <header className="flex items-start justify-between gap-6 border-b border-gray-300 pb-5">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {clinic?.logoUrl && <img src={clinic.logoUrl} alt="" className="h-14 w-auto object-contain" />}
        <div>
          <p className="text-xl font-bold">{clinic?.nombre || 'Consultorio odontológico'}</p>
          {clinic?.direccion && <p className="text-sm text-gray-600">{clinic.direccion}{clinic.localidad ? `, ${clinic.localidad}` : ''}</p>}
          <p className="text-sm text-gray-600">{[clinic?.telefono, clinic?.email].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-sm uppercase tracking-wide text-gray-500">{titulo}</p>
        {subtitulo}
      </div>
    </header>
  )
}

export function Hoja({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-100 print:bg-white py-8 print:py-0">
      {children}
    </div>
  )
}

export function Papel({ children }: { children: React.ReactNode }) {
  return <div className="max-w-3xl mx-auto bg-white shadow print:shadow-none p-10 print:p-0 text-gray-900">{children}</div>
}

export function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 break-inside-avoid-page">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 border-b border-gray-200 pb-1 mb-2">{titulo}</h2>
      {children}
    </section>
  )
}

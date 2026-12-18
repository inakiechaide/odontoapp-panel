'use client'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { MonthInput } from '@/components/ui/DateTime'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Printer, AlertTriangle } from 'lucide-react'
import api from '@/lib/api'
import { formatDate, money } from '@/lib/utils'
import { useObrasSociales, useClinic } from '@/hooks/useCatalog'

function mesActual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Prestaciones realizadas en el mes a pacientes de una obra social, para presentar
export function Liquidacion() {
  const { opciones } = useObrasSociales()
  const { data: clinic } = useClinic()
  const [codigo, setCodigo] = useState('')
  const [mes, setMes] = useState(mesActual)

  const { data, isLoading } = useQuery<any>({
    queryKey: ['liquidacion', codigo, mes],
    queryFn: async () => (await api.get('/stats/liquidacion', { params: { obraSocial: codigo, mes } })).data,
    enabled: !!codigo,
  })

  function exportarCsv() {
    if (!data?.filas?.length) return
    const head = ['Fecha', 'Paciente', 'DNI', 'Nro afiliado', 'Plan', 'Prestación', 'Código', 'Nro autorización', 'Coseguro', 'Profesional', 'Matrícula']
    const rows = data.filas.map((f: any) => [
      formatDate(f.fecha), f.paciente, f.dni ?? '', f.nroAfiliado ?? '', f.plan ?? '', f.prestacion, f.codigoPrestacion ?? '',
      f.nroAutorizacion ?? '', f.coseguro ?? '', f.profesional, f.matricula ?? '',
    ])
    const csv = [head, ...rows].map((r) => r.map((c: any) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `liquidacion-${codigo}-${mes}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const t = data?.totales
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Obra social</label>
          <select value={codigo} onChange={(e) => setCodigo(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm min-w-[200px]">
            <option value="">Elegí una obra social</option>
            {opciones.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Mes</label>
          <MonthInput value={mes} onChange={(e) => setMes(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        {data?.filas?.length > 0 && (
          <div className="flex gap-2 ml-auto">
            <button onClick={exportarCsv} className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"><Download className="w-4 h-4" /> Excel (CSV)</button>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-2 bg-gray-900 text-white rounded-lg text-sm hover:bg-gray-800"><Printer className="w-4 h-4" /> Imprimir</button>
          </div>
        )}
      </div>

      {!codigo ? (
        <p className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">Elegí una obra social y el mes para armar la planilla.</p>
      ) : isLoading ? (
        <SkeletonRows rows={5} />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 print:border-0">
          <div className="p-4 border-b border-gray-100">
            <p className="font-semibold text-gray-900">{data?.obraSocial?.nombre} · {mes.split('-').reverse().join('/')}</p>
            <p className="text-xs text-gray-500">{clinic?.nombre ?? ''}{clinic?.cuit ? ` · CUIT ${clinic.cuit}` : ''}</p>
            <div className="flex flex-wrap gap-4 mt-2 text-sm">
              <span>Prestaciones: <b>{t?.prestaciones ?? 0}</b></span>
              <span>Coseguros: <b>{money(t?.coseguros ?? 0)}</b></span>
              {t?.sinAutorizacion > 0 && (
                <span className="flex items-center gap-1 text-amber-700"><AlertTriangle className="w-4 h-4" /> {t.sinAutorizacion} sin número de autorización</span>
              )}
            </div>
          </div>
          {!data?.filas?.length ? (
            <p className="p-8 text-center text-sm text-gray-400">No hay turnos atendidos de esta obra social en el mes.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[860px]">
                <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500 uppercase">
                  <th className="text-left px-3 py-2.5">Fecha</th><th className="text-left px-3 py-2.5">Paciente</th>
                  <th className="text-left px-3 py-2.5">Afiliado</th><th className="text-left px-3 py-2.5">Prestación</th>
                  <th className="text-left px-3 py-2.5">Código</th><th className="text-left px-3 py-2.5">Autorización</th>
                  <th className="text-right px-3 py-2.5">Coseguro</th><th className="text-left px-3 py-2.5">Profesional</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {data.filas.map((f: any) => (
                    <tr key={f.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(f.fecha)}</td>
                      <td className="px-3 py-2">{f.paciente}{f.dni ? <span className="block text-xs text-gray-400">DNI {f.dni}</span> : null}</td>
                      <td className="px-3 py-2">{f.nroAfiliado ?? '—'}{f.plan ? <span className="block text-xs text-gray-400">Plan {f.plan}</span> : null}</td>
                      <td className="px-3 py-2">{f.prestacion}</td>
                      <td className="px-3 py-2">{f.codigoPrestacion ?? <span className="text-gray-400">—</span>}</td>
                      <td className="px-3 py-2">{f.nroAutorizacion ?? <span className="text-amber-700 text-xs">Falta</span>}</td>
                      <td className="px-3 py-2 text-right">{f.coseguro != null ? money(f.coseguro) : '—'}</td>
                      <td className="px-3 py-2">{f.profesional}{f.matricula ? <span className="block text-xs text-gray-400">MP {f.matricula}</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-gray-400 print:hidden">
        Incluye los turnos marcados como atendidos de pacientes con esa obra social. El código sale de la cobertura cargada para el tratamiento del turno; el número de autorización y el coseguro se cargan en el detalle del turno.
      </p>
    </div>
  )
}

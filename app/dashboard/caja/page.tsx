'use client'

// Caja: el día (con apertura y cierre/arqueo), un período (por medio, día y profesional)
// y la liquidación de honorarios por profesional. Todo se puede exportar a Excel (CSV).
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, endOfMonth, format, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Ban, Printer, Download, Lock, Unlock, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatTime, money, MEDIOS_PAGO, TIPOS_MOVIMIENTO, ymd } from '@/lib/utils'
import { useDentists, dentistName } from '@/hooks/useCatalog'
import { useUIStore } from '@/stores/ui.store'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { DateInput } from '@/components/ui/DateTime'
import { EmptyState } from '@/components/ui/EmptyState'
import { pedirTexto } from '@/components/ui/dialogs'

type Vista = 'dia' | 'periodo' | 'liquidacion'

// Exporta filas a un CSV que Excel abre bien (separador ; y acentos)
function exportarCSV(nombre: string, filas: (string | number)[][]) {
  const esc = (v: string | number) => {
    const t = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '')
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const csv = '\uFEFF' + filas.map((f) => f.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = nombre; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export default function CajaPage() {
  const [vista, setVista] = useState<Vista>('dia')
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Caja</h1>
          <p className="text-sm text-gray-500 mt-0.5">Lo cobrado por día y por período, apertura y cierre, y honorarios de cada profesional.</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5 print:hidden">
          {([['dia', 'Día'], ['periodo', 'Período'], ['liquidacion', 'Honorarios']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setVista(k)} className={cn('px-3.5 py-1.5 rounded-md text-sm', vista === k ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-600')}>{l}</button>
          ))}
        </div>
      </div>
      {vista === 'dia' && <CajaDia />}
      {vista === 'periodo' && <CajaPeriodo />}
      {vista === 'liquidacion' && <Liquidacion />}
    </div>
  )
}

// ── Día ───────────────────────────────────────────────────────────
function CajaDia() {
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const [fecha, setFecha] = useState(() => new Date())
  const dia = ymd(fecha)
  const { data, isLoading } = useQuery<any>({ queryKey: ['caja', dia], queryFn: async () => (await api.get('/caja', { params: { date: dia } })).data })
  const { data: ses } = useQuery<any>({ queryKey: ['caja-sesion', dia], queryFn: async () => (await api.get('/caja/sesion', { params: { fecha: dia } })).data })
  const refrescar = () => { qc.invalidateQueries({ queryKey: ['caja', dia] }); qc.invalidateQueries({ queryKey: ['caja-sesion', dia] }) }

  async function anular(m: any) {
    const motivo = await pedirTexto({ titulo: `Anular ${TIPOS_MOVIMIENTO[m.tipo]?.toLowerCase()} de ${money(m.monto)}`, mensaje: `${m.patient?.nombre ?? ''} ${m.patient?.apellido ?? ''}`.trim(), etiqueta: 'Motivo (queda registrado)', obligatorio: true, aceptar: 'Anular', peligro: true })
    if (!motivo?.trim()) return
    try { await api.post(`/account/movements/${m.id}/anular`, { motivo: motivo.trim() }); toast.success('Movimiento anulado'); refrescar() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo anular') }
  }
  async function abrir() {
    const v = await pedirTexto({ titulo: 'Abrir caja', mensaje: format(fecha, "EEEE d 'de' MMMM", { locale: es }), etiqueta: 'Efectivo inicial en la caja (cambio)', tipo: 'importe', valor: '0', aceptar: 'Abrir caja' })
    if (v === null) return
    try { await api.post('/caja/abrir', { fecha: dia, montoInicial: v || 0 }); toast.success('Caja abierta'); refrescar() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo abrir') }
  }
  async function cerrar() {
    const v = await pedirTexto({
      titulo: 'Cerrar caja (arqueo)',
      mensaje: `Debería haber ${money(ses?.efectivoEsperado ?? 0)} en efectivo (inicial ${money(ses?.sesion?.montoInicial ?? 0)} + cobrado en efectivo ${money(ses?.efectivoDelDia ?? 0)}).`,
      etiqueta: 'Efectivo contado', tipo: 'importe', obligatorio: true, aceptar: 'Cerrar caja',
    })
    if (v === null) return
    try {
      const r = (await api.post('/caja/cerrar', { fecha: dia, efectivoContado: v })).data
      const dif = Number(r.diferencia ?? 0)
      toast.success(dif === 0 ? 'Caja cerrada: coincide' : `Caja cerrada con diferencia de ${money(dif)}`)
      refrescar()
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo cerrar') }
  }
  async function reabrir() {
    try { await api.post('/caja/reabrir', { fecha: dia }); refrescar() } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo reabrir') }
  }

  const movs: any[] = data?.movimientos ?? []
  const porMedio: Record<string, number> = data?.porMedio ?? {}
  const s = ses?.sesion
  const exportar = () => exportarCSV(`caja-${dia}.csv`, [
    ['Hora', 'Paciente', 'Tipo', 'Concepto', 'Medio', 'Monto', 'Anulado'],
    ...movs.map((m) => [formatTime(m.fecha), `${m.patient?.apellido ?? ''}, ${m.patient?.nombre ?? ''}`, TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo, m.concepto ?? '', m.medio ? MEDIOS_PAGO[m.medio] ?? m.medio : '', Number(m.monto), m.anulado ? 'Sí' : '']),
  ])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button onClick={() => setFecha(subDays(fecha, 1))} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50" aria-label="Día anterior"><ChevronLeft className="w-4 h-4" /></button>
        <DateInput value={dia} onChange={(e) => e.target.value && setFecha(new Date(`${e.target.value}T12:00:00`))} className="w-40 px-3 py-2" />
        <button onClick={() => setFecha(addDays(fecha, 1))} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50" aria-label="Día siguiente"><ChevronRight className="w-4 h-4" /></button>
        <button onClick={() => setFecha(new Date())} className="px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Hoy</button>
        <span className="text-sm text-gray-500 first-letter:uppercase ml-1">{format(fecha, "EEEE d 'de' MMMM", { locale: es })}</span>
        <div className="ml-auto flex gap-2">
          <button onClick={exportar} disabled={!movs.length} className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50"><Download className="w-4 h-4" /> Excel</button>
          <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50"><Printer className="w-4 h-4" /> Imprimir</button>
        </div>
      </div>

      {/* Apertura y cierre */}
      <div className={cn('rounded-xl border p-4 flex flex-wrap items-center gap-3', !s ? 'bg-amber-50/60 border-amber-200' : s.cerradaAt ? 'bg-gray-50 border-gray-200' : 'bg-emerald-50/50 border-emerald-200')}>
        {!s ? <Lock className="w-5 h-5 text-amber-600" /> : s.cerradaAt ? <Lock className="w-5 h-5 text-gray-500" /> : <Unlock className="w-5 h-5 text-emerald-600" />}
        <div className="flex-1 min-w-[220px] text-sm">
          {!s ? <p className="font-medium text-amber-900">La caja de este día no está abierta</p>
            : s.cerradaAt ? (
              <>
                <p className="font-medium text-gray-900">Caja cerrada{s.cerradaPor ? ` por ${s.cerradaPor}` : ''} a las {formatTime(s.cerradaAt)}</p>
                <p className="text-gray-600">Esperado {money(s.efectivoEsperado)} · Contado {money(s.efectivoContado)} · {Number(s.diferencia) === 0 ? <b className="text-emerald-700">coincide</b> : <b className={Number(s.diferencia) < 0 ? 'text-red-700' : 'text-amber-700'}>diferencia {money(s.diferencia)}</b>}</p>
              </>
            ) : (
              <>
                <p className="font-medium text-emerald-900">Caja abierta{s.abiertaPor ? ` por ${s.abiertaPor}` : ''} a las {formatTime(s.abiertaAt)}</p>
                <p className="text-gray-600">Inicial {money(s.montoInicial)} · Efectivo cobrado {money(ses?.efectivoDelDia ?? 0)} · Debería haber <b>{money(ses?.efectivoEsperado ?? 0)}</b></p>
              </>
            )}
        </div>
        <div className="print:hidden">
          {!s ? <button onClick={abrir} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">Abrir caja</button>
            : !s.cerradaAt ? <button onClick={cerrar} className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg hover:bg-gray-800">Cerrar caja</button>
              : user?.role === 'ADMIN' && <button onClick={reabrir} className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-white">Reabrir</button>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2 md:col-span-1 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <p className="text-sm text-emerald-800">Total cobrado</p>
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

      <div className="bg-white rounded-xl border border-gray-200">
        {isLoading ? <SkeletonRows rows={4} /> : movs.length === 0 ? (
          <EmptyState icon={Wallet} titulo="Sin movimientos este día" texto="Los cobros se registran al terminar la atención o desde la ficha del paciente (Presupuestos y pagos)." />
        ) : (
          <>
            <ul className="md:hidden divide-y divide-gray-100">
              {movs.map((m) => (
                <li key={m.id} className={cn('flex items-start gap-3 px-4 py-3', m.anulado && 'opacity-50')}>
                  <div className="flex-1 min-w-0">
                    <Link href={`/dashboard/pacientes/${m.patient?.id}`} className="text-sm font-medium text-gray-900">{m.patient?.apellido}, {m.patient?.nombre}</Link>
                    <p className="text-xs text-gray-500">{formatTime(m.fecha)} · {TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo}{m.medio ? ` · ${MEDIOS_PAGO[m.medio] ?? m.medio}` : ''}{m.anulado ? ' · anulado' : ''}</p>
                    {m.concepto && <p className="text-xs text-gray-500 truncate">{m.concepto}</p>}
                  </div>
                  <span className={cn('text-sm font-semibold', m.anulado && 'line-through', m.tipo !== 'CARGO' ? 'text-emerald-700' : 'text-gray-500')}>{money(m.monto)}</span>
                  {!m.anulado && <button onClick={() => anular(m)} aria-label="Anular" className="text-gray-300 hover:text-red-600"><Ban className="w-4 h-4" /></button>}
                </li>
              ))}
            </ul>
            <table className="hidden md:table w-full text-sm">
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
          </>
        )}
      </div>
      <p className="text-xs text-gray-500">Los cargos (prestaciones) suman a la deuda del paciente y no son dinero cobrado.</p>
    </div>
  )
}

// ── Período ───────────────────────────────────────────────────────
function rangos() {
  const hoy = new Date()
  return [
    { k: 'semana', l: 'Esta semana', d: startOfWeek(hoy, { weekStartsOn: 1 }), h: hoy },
    { k: 'mes', l: 'Este mes', d: startOfMonth(hoy), h: hoy },
    { k: 'mes_ant', l: 'Mes anterior', d: startOfMonth(subMonths(hoy, 1)), h: endOfMonth(subMonths(hoy, 1)) },
    { k: '30', l: 'Últimos 30 días', d: subDays(hoy, 29), h: hoy },
  ]
}

function useRango() {
  const r = rangos()
  const [desde, setDesde] = useState(ymd(r[1].d))
  const [hasta, setHasta] = useState(ymd(r[1].h))
  const selector = (
    <div className="flex flex-wrap items-center gap-2">
      {r.map((x) => (
        <button key={x.k} onClick={() => { setDesde(ymd(x.d)); setHasta(ymd(x.h)) }}
          className={cn('px-3 py-1.5 rounded-full text-sm border', desde === ymd(x.d) && hasta === ymd(x.h) ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>{x.l}</button>
      ))}
      <span className="flex items-center gap-1.5 text-sm text-gray-500">
        <DateInput value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} className="w-36 px-2.5 py-1.5" aria-label="Desde" />
        a
        <DateInput value={hasta} min={desde} onChange={(e) => e.target.value && setHasta(e.target.value)} className="w-36 px-2.5 py-1.5" aria-label="Hasta" />
      </span>
    </div>
  )
  return { desde, hasta, selector }
}

function CajaPeriodo() {
  const { desde, hasta, selector } = useRango()
  const { data: dentists } = useDentists()
  const [dentistId, setDentistId] = useState('')
  const { data, isLoading } = useQuery<any>({
    queryKey: ['caja-resumen', desde, hasta, dentistId],
    queryFn: async () => (await api.get('/caja/resumen', { params: { desde, hasta, dentistId: dentistId || undefined } })).data,
  })
  const porMedio: Record<string, number> = data?.porMedio ?? {}
  const total = data?.totalIngresos ?? 0
  const dias = useMemo(() => Object.entries<any>(data?.porDia ?? {}).sort((a, b) => a[0].localeCompare(b[0])), [data])
  const maxDia = Math.max(1, ...dias.map(([, v]) => v.ingresos))
  const nombreProf = (id: string) => id === 'SIN' ? 'Sin turno asociado' : dentistName((dentists ?? []).find((d: any) => d.id === id)) || 'Profesional'

  const exportar = () => exportarCSV(`caja-${desde}-a-${hasta}.csv`, [
    ['Fecha', 'Hora', 'Paciente', 'Tipo', 'Concepto', 'Medio', 'Profesional', 'Monto'],
    ...(data?.movimientos ?? []).map((m: any) => [format(new Date(m.fecha), 'dd/MM/yyyy'), formatTime(m.fecha), `${m.patient?.apellido ?? ''}, ${m.patient?.nombre ?? ''}`, TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo, m.concepto ?? '', m.medio ? MEDIOS_PAGO[m.medio] ?? m.medio : '', m.dentistId ? nombreProf(m.dentistId) : '', Number(m.monto)]),
  ])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        {selector}
        <div className="flex gap-2">
          <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className="px-3 py-1.5 border rounded-lg text-sm" aria-label="Profesional">
            <option value="">Todos los profesionales</option>
            {(dentists ?? []).map((d: any) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
          </select>
          <button onClick={exportar} disabled={!data?.movimientos?.length} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50"><Download className="w-4 h-4" /> Excel</button>
        </div>
      </div>
      {isLoading ? <SkeletonRows rows={4} /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="col-span-2 md:col-span-1 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-sm text-emerald-800">Total cobrado</p>
              <p className="text-2xl font-bold text-emerald-900">{money(total)}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-sm text-gray-500">Prestaciones cargadas</p><p className="text-xl font-semibold text-gray-900">{money(data?.totalCargos ?? 0)}</p></div>
            <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-sm text-gray-500">Días con cobros</p><p className="text-xl font-semibold text-gray-900">{dias.filter(([, v]) => v.ingresos > 0).length}</p></div>
            <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-sm text-gray-500">Promedio por día</p><p className="text-xl font-semibold text-gray-900">{money(dias.length ? total / Math.max(1, dias.filter(([, v]) => v.ingresos > 0).length) : 0)}</p></div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="font-semibold text-gray-900 text-sm mb-3">Por medio de pago</p>
              {Object.keys(porMedio).length === 0 ? <p className="text-sm text-gray-500">Sin cobros en el período</p> : (
                <ul className="space-y-2.5">
                  {Object.entries(porMedio).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                    <li key={k}>
                      <div className="flex justify-between text-sm"><span className="text-gray-700">{MEDIOS_PAGO[k] ?? k}</span><span className="font-medium text-gray-900">{money(v)} <span className="text-gray-400 font-normal">· {Math.round((v / (total || 1)) * 100)}%</span></span></div>
                      <div className="h-2 rounded-full bg-gray-100 mt-1"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(v / (total || 1)) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="font-semibold text-gray-900 text-sm mb-3">Por profesional</p>
              {Object.keys(data?.porProfesional ?? {}).length === 0 ? <p className="text-sm text-gray-500">Sin cobros en el período</p> : (
                <ul className="divide-y divide-gray-100">
                  {Object.entries<number>(data.porProfesional).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                    <li key={k} className="flex justify-between py-2 text-sm"><span className="text-gray-700">{nombreProf(k)}</span><span className="font-medium text-gray-900">{money(v)}</span></li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="font-semibold text-gray-900 text-sm mb-3">Por día</p>
            {dias.length === 0 ? <p className="text-sm text-gray-500">Sin movimientos en el período</p> : (
              <div className="flex items-end gap-1 h-36">
                {dias.map(([d, v]) => (
                  <div key={d} className="flex-1 min-w-[6px] flex flex-col items-center gap-1 group" title={`${format(new Date(`${d}T12:00:00`), 'EEE d/MM', { locale: es })}: ${money(v.ingresos)}`}>
                    <div className="w-full max-w-[48px] rounded-t bg-brand-500/80 group-hover:bg-brand-600" style={{ height: `${Math.max(2, (v.ingresos / maxDia) * 120)}px` }} />
                    {dias.length <= 16 && <span className="text-[10px] text-gray-500">{d.slice(8, 10)}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ── Liquidación de honorarios ─────────────────────────────────────
function Liquidacion() {
  const { desde, hasta, selector } = useRango()
  const { data, isLoading } = useQuery<any>({
    queryKey: ['caja-liquidacion', desde, hasta],
    queryFn: async () => (await api.get('/caja/liquidacion', { params: { desde, hasta } })).data,
  })
  const filas: any[] = data?.filas ?? []
  const exportar = () => exportarCSV(`honorarios-${desde}-a-${hasta}.csv`, [
    ['Profesional', 'Cobros', 'Cobrado', 'Porcentaje', 'Honorarios'],
    ...filas.map((f) => [f.nombre, f.cobros, f.cobrado, f.porcentaje ?? '', f.honorarios ?? '']),
    ['Sin turno asociado', '', data?.sinProfesional ?? 0, '', ''],
  ])
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        {selector}
        <button onClick={exportar} disabled={!filas.length} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50"><Download className="w-4 h-4" /> Excel</button>
      </div>
      <div className="bg-white rounded-xl border border-gray-200">
        {isLoading ? <SkeletonRows rows={3} /> : !filas.length ? (
          <EmptyState icon={Wallet} titulo="Sin cobros asociados a profesionales" texto="Se calculan con los cobros hechos al terminar un turno. Cargá el porcentaje de honorarios de cada uno en Profesionales." />
        ) : (
          <>
          <ul className="md:hidden divide-y divide-gray-100">
            {filas.map((f) => (
              <li key={f.dentistId} className="px-4 py-3">
                <div className="flex justify-between gap-2"><span className="font-medium text-gray-900">{f.nombre}</span><span className="font-semibold text-gray-900">{f.honorarios != null ? money(f.honorarios) : '—'}</span></div>
                <p className="text-xs text-gray-500">Cobrado {money(f.cobrado)} · {f.cobros} cobros · {f.porcentaje != null ? `${f.porcentaje}%` : <Link href="/dashboard/odontologos" className="text-brand-700 underline">cargar %</Link>}</p>
              </li>
            ))}
            <li className="px-4 py-2.5 text-sm flex justify-between text-gray-500"><span>Sin turno asociado</span><span>{money(data?.sinProfesional ?? 0)}</span></li>
            <li className="px-4 py-2.5 text-sm flex justify-between font-semibold"><span>Total cobrado</span><span>{money(data?.total ?? 0)}</span></li>
          </ul>
          <table className="hidden md:table w-full text-sm">
            <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500 uppercase">
              <th className="text-left px-4 py-2.5">Profesional</th><th className="text-right px-3 py-2.5 hidden sm:table-cell">Cobros</th>
              <th className="text-right px-3 py-2.5">Cobrado</th><th className="text-right px-3 py-2.5">%</th><th className="text-right px-4 py-2.5">Honorarios</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {filas.map((f) => (
                <tr key={f.dentistId}>
                  <td className="px-4 py-3 font-medium text-gray-900">{f.nombre}</td>
                  <td className="px-3 py-3 text-right text-gray-600 hidden sm:table-cell">{f.cobros}</td>
                  <td className="px-3 py-3 text-right text-gray-900">{money(f.cobrado)}</td>
                  <td className="px-3 py-3 text-right text-gray-600">{f.porcentaje != null ? `${f.porcentaje}%` : <Link href="/dashboard/odontologos" className="text-brand-700 hover:underline text-xs">cargar</Link>}</td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-900">{f.honorarios != null ? money(f.honorarios) : '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-gray-200 text-sm">
              <tr><td className="px-4 py-2.5 text-gray-500">Cobros sin turno asociado</td><td className="hidden sm:table-cell" /><td className="px-3 py-2.5 text-right text-gray-600">{money(data?.sinProfesional ?? 0)}</td><td /><td /></tr>
              <tr><td className="px-4 py-2.5 font-semibold text-gray-900">Total cobrado</td><td className="hidden sm:table-cell" /><td className="px-3 py-2.5 text-right font-semibold">{money(data?.total ?? 0)}</td><td /><td className="px-4 py-2.5 text-right font-semibold">{money(filas.reduce((a, f) => a + (f.honorarios ?? 0), 0))}</td></tr>
            </tfoot>
          </table>
          </>
        )}
      </div>
    </div>
  )
}

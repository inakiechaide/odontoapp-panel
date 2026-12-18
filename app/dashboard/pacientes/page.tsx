'use client'
import { SkeletonRows } from '@/components/ui/Skeleton'

import { useState } from 'react'
import { useDebounce } from 'use-debounce'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Search, UserPlus, ChevronRight, PhoneCall, MessageCircle, Download, ArrowUpDown, Cake } from 'lucide-react'
import { formatDistanceToNowStrict } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import Link from 'next/link'
import api from '@/lib/api'
import { usePatients } from '@/hooks/useData'
import { useObrasSociales, useClinic } from '@/hooks/useCatalog'
import { cn, formatDate, money, waLink } from '@/lib/utils'

type Vista = 'todos' | 'recall'

const FILTROS = [
  { k: '', l: 'Todos' },
  { k: 'deudores', l: 'Con deuda' },
  { k: 'pendientes', l: 'Tratamiento pendiente' },
  { k: 'sin_turno', l: 'Sin próximo turno' },
  { k: 'inactivos', l: 'Sin venir hace +6 meses' },
  { k: 'cumple', l: 'Cumplen este mes' },
]
const ORDENES = [
  { k: '', l: 'Apellido (A-Z)' },
  { k: 'recientes', l: 'Últimos cargados' },
  { k: 'ultima_visita', l: 'Visita más reciente' },
  { k: 'ultima_visita_asc', l: 'Visita más antigua' },
  { k: 'saldo', l: 'Mayor deuda' },
]
const hace = (f?: string | null) => f ? formatDistanceToNowStrict(new Date(f), { locale: es, addSuffix: true }) : null
const cumpleDia = (f?: string | null) => f ? Number(f.slice(8, 10)) : null

function RecallLista() {
  const [meses, setMeses] = useState(6)
  const { data: clinic } = useClinic()
  const { data, isLoading } = useQuery<{ inactivos: any[]; tratamientos: any[] }>({
    queryKey: ['patients-recall', meses],
    queryFn: async () => (await api.get('/patients/recall', { params: { meses } })).data,
  })
  const lugar = clinic?.nombre ? ` de ${clinic.nombre}` : ''
  const msgControl = (n: string) => `Hola ${n}! Te escribimos del consultorio${lugar}. Ya pasó un tiempo desde tu último control, ¿querés que te demos un turno? 🦷`
  const msgTrat = (n: string) => `Hola ${n}! Te escribimos del consultorio${lugar}. Quedó pendiente continuar tu tratamiento, ¿te damos un turno para seguir? 🦷`

  const fila = (p: any, extra: string, msg: string) => {
    const wa = waLink(p.telefonoWhatsapp, msg)
    return (
      <div key={p.id} className="flex items-center gap-3 px-5 py-3">
        <div className="flex-1 min-w-0">
          <Link href={`/dashboard/pacientes/${p.id}`} className="font-medium text-gray-900 hover:underline">{p.apellido}, {p.nombre}</Link>
          <p className="text-xs text-gray-500 truncate">{extra}</p>
        </div>
        {wa ? (
          <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-green-200 text-green-700 rounded-lg hover:bg-green-50">
            <MessageCircle className="w-3.5 h-3.5" /> Escribir
          </a>
        ) : <span className="text-xs text-gray-400">Sin WhatsApp</span>}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        Sin venir hace más de
        <select value={meses} onChange={(e) => setMeses(Number(e.target.value))} className="px-2 py-1 border border-gray-300 rounded-lg text-sm">
          {[3, 6, 9, 12, 18, 24].map((m) => <option key={m} value={m}>{m} meses</option>)}
        </select>
        <span className="text-gray-400">· solo pacientes sin turnos futuros</span>
      </div>
      {isLoading ? <SkeletonRows rows={8} avatar /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-gray-200">
            <h3 className="px-5 py-3 border-b border-gray-100 font-semibold text-gray-800 text-sm">
              Tratamiento sin terminar <span className="text-gray-400 font-normal">({data?.tratamientos.length ?? 0})</span>
            </h3>
            <div className="divide-y divide-gray-50 max-h-[60vh] overflow-y-auto">
              {data?.tratamientos.length ? data.tratamientos.map((p) => fila(p, p.tratamientos, msgTrat(p.nombre)))
                : <p className="p-6 text-center text-sm text-gray-400">Nadie con tratamientos pendientes sin turno</p>}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200">
            <h3 className="px-5 py-3 border-b border-gray-100 font-semibold text-gray-800 text-sm">
              Control vencido <span className="text-gray-400 font-normal">({data?.inactivos.length ?? 0})</span>
            </h3>
            <div className="divide-y divide-gray-50 max-h-[60vh] overflow-y-auto">
              {data?.inactivos.length ? data.inactivos.map((p) => fila(p, `Última visita: ${formatDate(p.ultimaVisita)} · ${p.visitas} visita${p.visitas > 1 ? 's' : ''}`, msgControl(p.nombre)))
                : <p className="p-6 text-center text-sm text-gray-400">Nadie con control vencido</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function PacientesPage() {
  const router = useRouter()
  const [vista, setVista] = useState<Vista>('todos')
  const [search, setSearch] = useState('')
  const [obraSocial, setObraSocial] = useState('')
  const [page, setPage] = useState(1)
  const [filtro, setFiltro] = useState('')
  const [orden, setOrden] = useState('')
  const [exportando, setExportando] = useState(false)
  const [debouncedSearch] = useDebounce(search, 400)
  const { opciones, label: osLabel } = useObrasSociales()

  const params = { q: debouncedSearch || undefined, obraSocial: obraSocial || undefined, filtro: filtro || undefined, orden: orden || undefined }
  const { data, isLoading } = usePatients({ ...params, page, limit: 20 })
  const ordenarPor = (k: string) => { setOrden((o) => (o === k && k === 'ultima_visita' ? 'ultima_visita_asc' : k)); setPage(1) }

  async function exportar() {
    setExportando(true)
    try {
      const todos: any[] = []
      for (let pg = 1; pg < 100; pg++) {
        const r = (await api.get('/patients', { params: { ...params, page: pg, limit: 100 } })).data
        todos.push(...r.data)
        if (pg >= r.meta.totalPages) break
      }
      const esc = (v: any) => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
      const filas = [['Apellido', 'Nombre', 'DNI', 'WhatsApp', 'Email', 'Cobertura', 'Nacimiento', 'Última visita', 'Próximo turno', 'Saldo'],
        ...todos.map((p) => [p.apellido, p.nombre, p.dni, p.telefonoWhatsapp, p.email, p.obraSocial ? osLabel(p.obraSocial) : 'Particular',
          p.fechaNacimiento ? formatDate(p.fechaNacimiento.slice(0, 10)) : '', p.ultimaVisita ? formatDate(p.ultimaVisita) : '',
          p.proximoTurno ? formatDate(p.proximoTurno, 'dd/MM/yyyy HH:mm') : '', String(p.saldo ?? 0).replace('.', ',')])]
      const csv = '\uFEFF' + filas.map((f) => f.map(esc).join(';')).join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a'); a.href = url; a.download = `pacientes${filtro ? `-${filtro}` : ''}.csv`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      toast.success(`${todos.length} pacientes exportados`)
    } catch { toast.error('No se pudo exportar') } finally { setExportando(false) }
  }
  const patients: any[] = data?.data ?? []
  const meta = data?.meta

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Pacientes</h1>
        <Link href="/dashboard/pacientes/nuevo" className="flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">
          <UserPlus className="w-4 h-4" /> Nuevo paciente
        </Link>
      </div>

      <div className="flex gap-1 border-b border-gray-200">
        {([['todos', 'Todos'], ['recall', 'Volver a llamar']] as const).map(([v, l]) => (
          <button key={v} onClick={() => setVista(v)}
            className={cn('px-4 py-2 text-sm font-medium border-b-2 -mb-px flex items-center gap-1.5', vista === v ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            {v === 'recall' && <PhoneCall className="w-3.5 h-3.5" />} {l}
          </button>
        ))}
      </div>

      {vista === 'recall' ? <RecallLista /> : (
        <>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Buscar por nombre, DNI, teléfono…"
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <select value={obraSocial} onChange={(e) => { setObraSocial(e.target.value); setPage(1) }}
              className="px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" aria-label="Obra social">
              <option value="">Todas las coberturas</option>
              {opciones.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={orden} onChange={(e) => { setOrden(e.target.value); setPage(1) }}
              className="px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" aria-label="Ordenar por">
              {ORDENES.map((o) => <option key={o.k} value={o.k}>{o.l}</option>)}
            </select>
            <button onClick={exportar} disabled={exportando} className="flex items-center justify-center gap-1.5 px-3 py-2.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50" title="Exportar a Excel">
              <Download className="w-4 h-4" /> {exportando ? 'Exportando…' : 'Excel'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTROS.map((f) => (
              <button key={f.k} onClick={() => { setFiltro(f.k); setPage(1) }}
                className={cn('px-3 py-1.5 rounded-full text-sm border', filtro === f.k ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>
                {f.l}
              </button>
            ))}
            {meta && (filtro || debouncedSearch || obraSocial) && <span className="self-center text-sm text-gray-500 ml-1">{meta.total} paciente{meta.total !== 1 ? 's' : ''}</span>}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {isLoading ? (
              <SkeletonRows rows={8} avatar />
            ) : patients.length === 0 ? (
              <div className="p-8 text-center text-gray-500">{search || obraSocial || filtro ? 'Ningún paciente cumple con este filtro' : 'No hay pacientes registrados'}</div>
            ) : (
              <>
                <div className="overflow-x-auto"><table className="w-full text-sm table-fixed">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                      <th className="text-left px-3 sm:px-5 py-3">Paciente</th>
                      <th className="text-left px-4 py-3 hidden lg:table-cell w-36">Cobertura</th>
                      <th className="text-left px-4 py-3 hidden md:table-cell w-36"><button onClick={() => ordenarPor('ultima_visita')} className="flex items-center gap-1 uppercase hover:text-gray-800">Última visita <ArrowUpDown className={cn('w-3 h-3', orden.startsWith('ultima_visita') ? 'text-brand-600' : 'text-gray-300')} /></button></th>
                      <th className="text-left px-4 py-3 hidden md:table-cell w-32">Próximo turno</th>
                      <th className="text-right px-3 sm:px-4 py-3 w-24 sm:w-28"><button onClick={() => ordenarPor('saldo')} className="ml-auto flex items-center gap-1 uppercase hover:text-gray-800">Saldo <ArrowUpDown className={cn('w-3 h-3', orden === 'saldo' ? 'text-brand-600' : 'text-gray-300')} /></button></th>
                      <th className="w-8 sm:w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {patients.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/dashboard/pacientes/${p.id}`)}>
                        <td className="px-3 sm:px-5 py-3">
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-brand-100 hidden sm:flex items-center justify-center flex-shrink-0">
                              <span className="text-xs font-bold text-brand-700">{p.nombre[0]}{p.apellido[0]}</span>
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-gray-900 truncate">{p.apellido}, {p.nombre}{filtro === 'cumple' && p.fechaNacimiento && <span className="ml-1.5 inline-flex items-center gap-1 text-xs font-normal text-pink-700"><Cake className="w-3 h-3" /> {cumpleDia(p.fechaNacimiento)}</span>}</p>
                              <p className="text-xs text-gray-400 truncate">
                                {p.dni ? `DNI ${p.dni}` : p.telefonoWhatsapp || '—'}
                                <span className="hidden sm:inline">{p.dni && p.telefonoWhatsapp ? ` · ${p.telefonoWhatsapp}` : ''}</span>
                              </p>
                              {p.proximoTurno && <p className="md:hidden text-xs text-brand-700 truncate">Turno {formatDate(p.proximoTurno, 'dd/MM HH:mm')}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          {p.obraSocial ? <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full">{osLabel(p.obraSocial)}</span> : <span className="text-gray-400 text-xs">Particular</span>}
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell text-gray-600" title={p.ultimaVisita ? formatDate(p.ultimaVisita) : undefined}>{p.ultimaVisita ? hace(p.ultimaVisita) : <span className="text-gray-400">nunca</span>}</td>
                        <td className="px-4 py-3 hidden md:table-cell text-gray-600">{p.proximoTurno ? formatDate(p.proximoTurno, "dd/MM HH:mm") : <span className="text-gray-400">—</span>}</td>
                        <td className={cn('px-3 sm:px-4 py-3 text-right whitespace-nowrap text-xs sm:text-sm', p.saldo > 0 ? 'text-red-700 font-medium' : p.saldo < 0 ? 'text-green-700' : 'text-gray-400')}>
                          {p.saldo ? (p.saldo > 0 ? money(p.saldo) : `+${money(-p.saldo)}`) : '—'}
                        </td>
                        <td className="px-1 sm:px-4 py-3"><ChevronRight className="w-4 h-4 text-gray-400" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>

                {meta && meta.totalPages > 1 && (
                  <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100">
                    <span className="text-xs text-gray-400">{meta.total} pacientes · página {meta.page} de {meta.totalPages}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setPage((x) => Math.max(1, x - 1))} disabled={page === 1} className="px-3 py-1 text-xs border rounded hover:bg-gray-50 disabled:opacity-40">Anterior</button>
                      <button onClick={() => setPage((x) => Math.min(meta.totalPages, x + 1))} disabled={page === meta.totalPages} className="px-3 py-1 text-xs border rounded hover:bg-gray-50 disabled:opacity-40">Siguiente</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

'use client'

// Feriados (no se dan turnos) y vacaciones o ausencias de cada profesional
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarOff, Plus, Trash2, Plane } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { useDentists, dentistName } from '@/hooks/useCatalog'
import { DateInput } from '@/components/ui/DateTime'
import { confirmar } from '@/components/ui/dialogs'

const input = 'px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function FeriadosCard() {
  const qc = useQueryClient()
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [fecha, setFecha] = useState('')
  const [nombre, setNombre] = useState('')
  const { data: feriados } = useQuery<any[]>({ queryKey: ['feriados', anio], queryFn: async () => (await api.get('/feriados', { params: { anio } })).data })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['feriados'] })

  async function nacionales() {
    try { const r = (await api.post('/feriados/nacionales', { anio })).data; toast.success(r.creados ? `Se cargaron ${r.creados} feriados de ${anio}` : 'Ya estaban cargados'); refrescar() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo cargar') }
  }
  async function agregar() {
    try { await api.post('/feriados', { fecha, nombre }); setFecha(''); setNombre(''); refrescar() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo agregar') }
  }
  async function quitar(f: any) {
    if (!(await confirmar({ titulo: `Quitar el feriado del ${formatDate(f.fecha.slice(0, 10))}`, mensaje: 'Ese día se van a poder dar turnos.', aceptar: 'Quitar' }))) return
    await api.delete(`/feriados/${f.id}`); refrescar()
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-gray-900 flex items-center gap-2"><CalendarOff className="w-4 h-4 text-brand-600" /> Feriados</h2>
          <p className="text-sm text-gray-500 mt-0.5">Esos días no se ofrecen turnos (ni en la agenda ni por WhatsApp).</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={anio} onChange={(e) => setAnio(Number(e.target.value))} className={input} aria-label="Año">
            {[0, 1].map((d) => <option key={d} value={new Date().getFullYear() + d}>{new Date().getFullYear() + d}</option>)}
          </select>
          <button onClick={nacionales} className="px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cargar nacionales</button>
        </div>
      </div>
      {!feriados?.length ? <p className="text-sm text-gray-500">No hay feriados cargados para {anio}.</p> : (
        <ul className="grid sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-gray-100 text-sm">
          {feriados.map((f) => (
            <li key={f.id} className="flex items-center gap-2 py-1.5">
              <span className="w-24 text-gray-500 first-letter:uppercase">{formatDate(f.fecha.slice(0, 10), 'EEE dd/MM')}</span>
              <span className="flex-1 text-gray-800 truncate">{f.nombre}{f.tipo === 'CONSULTORIO' && <span className="text-xs text-gray-500"> · del consultorio</span>}</span>
              <button onClick={() => quitar(f)} aria-label="Quitar" className="text-gray-300 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
        <DateInput value={fecha} onChange={(e) => setFecha(e.target.value)} className={`${input} w-40`} />
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Día del odontólogo / cierre por inventario" className={`${input} flex-1 min-w-[200px]`} />
        <button onClick={agregar} disabled={!fecha || !nombre.trim()} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg disabled:opacity-50"><Plus className="w-4 h-4" /> Agregar día</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-gray-500">No son feriados nacionales, pero muchos consultorios cierran:</span>
        {[['12-24', 'Nochebuena'], ['12-31', 'Fin de año']].map(([md, n]) => {
          const ya = feriados?.some((f) => f.fecha.slice(5, 10) === md)
          return (
            <button key={md} disabled={ya} onClick={async () => { try { await api.post('/feriados', { fecha: `${anio}-${md}`, nombre: n }); refrescar() } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo agregar') } }}
              className="px-3 py-1 rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40">{ya ? '✓ ' : '+ '}{n} ({md.slice(3)}/12)</button>
          )
        })}
      </div>
      <Vacaciones />
    </div>
  )
}

function Vacaciones() {
  const qc = useQueryClient()
  const { data: dentists } = useDentists()
  const [dentistId, setDentistId] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [motivo, setMotivo] = useState('Vacaciones')
  const { data: bloques } = useQuery<any[]>({ queryKey: ['vacaciones'], queryFn: async () => (await api.get('/schedule-blocks')).data })
  const largos = (bloques ?? []).filter((b) => new Date(b.fechaFin).getTime() - new Date(b.fechaInicio).getTime() >= 20 * 3600_000)

  async function guardar() {
    try {
      await api.post('/schedule-blocks', { dentistId, fechaInicio: `${desde}T00:00:00-03:00`, fechaFin: `${hasta || desde}T23:59:00-03:00`, motivo, tipo: 'VACACIONES' })
      toast.success('Listo: esos días no se dan turnos con este profesional'); setDesde(''); setHasta('')
      qc.invalidateQueries({ queryKey: ['vacaciones'] })
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') }
  }
  async function quitar(b: any) {
    if (!(await confirmar({ titulo: 'Quitar esta ausencia', aceptar: 'Quitar' }))) return
    await api.delete(`/schedule-blocks/${b.id}`); qc.invalidateQueries({ queryKey: ['vacaciones'] })
  }
  return (
    <div className="border-t border-gray-100 pt-4 space-y-3">
      <h3 className="font-medium text-gray-900 text-sm flex items-center gap-2"><Plane className="w-4 h-4 text-brand-600" /> Vacaciones y ausencias</h3>
      {largos.length > 0 && (
        <ul className="text-sm divide-y divide-gray-100">
          {largos.map((b) => (
            <li key={b.id} className="flex items-center gap-2 py-1.5">
              <span className="flex-1"><b className="font-medium">{dentistName(b.dentist)}</b> · {formatDate(b.fechaInicio)} al {formatDate(b.fechaFin)}{b.motivo ? ` · ${b.motivo}` : ''}</span>
              <button onClick={() => quitar(b)} aria-label="Quitar" className="text-gray-300 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={input} aria-label="Profesional">
          <option value="">Profesional…</option>
          {(dentists ?? []).map((d: any) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
        </select>
        <DateInput value={desde} onChange={(e) => setDesde(e.target.value)} className={`${input} w-36`} />
        <DateInput value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={`${input} w-36`} />
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={`${input} w-36`} aria-label="Motivo" />
        <button onClick={guardar} disabled={!dentistId || !desde} className="px-3 py-2 bg-brand-600 text-white text-sm rounded-lg disabled:opacity-50">Agregar</button>
      </div>
    </div>
  )
}

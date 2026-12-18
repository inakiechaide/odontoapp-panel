'use client'

// Panel lateral de la agenda: calendario del mes y lista de espera
import { useState } from 'react'
import Link from 'next/link'
import { DayPicker } from 'react-day-picker'
import { es } from 'date-fns/locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, X, ListOrdered, CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import { useDentists, dentistName } from '@/hooks/useCatalog'

export function MiniCalendario({ fecha, onChange }: { fecha: Date; onChange: (d: Date) => void }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-2 flex justify-center">
      <DayPicker
        mode="single" locale={es} weekStartsOn={1} selected={fecha} month={fecha} onMonthChange={(m) => onChange(m)}
        onSelect={(d) => d && onChange(d)} showOutsideDays
        classNames={{
          caption: 'flex items-center justify-between gap-2 mb-1 px-1',
          caption_label: 'text-sm font-semibold text-gray-900 capitalize',
          nav: 'flex gap-0.5', nav_button: 'p-1 rounded-md hover:bg-gray-100 text-gray-600',
          table: 'border-collapse', head_cell: 'w-8 h-7 text-[10px] font-semibold text-gray-400 uppercase',
          cell: 'p-0', day: 'w-8 h-8 rounded-lg text-[13px] text-gray-800 hover:bg-gray-100',
          day_selected: '!bg-brand-600 !text-white font-semibold', day_today: 'font-bold text-brand-700 ring-1 ring-brand-300',
          day_outside: 'text-gray-300',
        }}
        components={{ IconLeft: () => <ChevronLeft className="w-4 h-4" />, IconRight: () => <ChevronRight className="w-4 h-4" /> }}
      />
    </div>
  )
}

export function ListaEspera() {
  const qc = useQueryClient()
  const openModal = useUIStore((s) => s.openModal)
  const { data: dentists } = useDentists()
  const [agregando, setAgregando] = useState(false)
  const { data } = useQuery<any[]>({ queryKey: ['waiting-list'], queryFn: async () => (await api.get('/waiting-list')).data })
  const lista = data ?? []

  async function quitar(w: any) {
    try { await api.put(`/waiting-list/${w.id}`, { status: 'CANCELADO' }); qc.invalidateQueries({ queryKey: ['waiting-list'] }) } catch { toast.error('No se pudo quitar') }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
        <p className="text-sm font-semibold text-gray-900 flex items-center gap-1.5"><ListOrdered className="w-4 h-4 text-brand-600" /> Lista de espera {lista.length > 0 && <span className="text-gray-400 font-normal">({lista.length})</span>}</p>
        <button onClick={() => setAgregando((v) => !v)} className="p-1 rounded-md hover:bg-gray-100 text-gray-600" aria-label="Agregar a la lista de espera"><Plus className="w-4 h-4" /></button>
      </div>
      {agregando && <AgregarEspera dentists={dentists ?? []} onOk={() => { setAgregando(false); qc.invalidateQueries({ queryKey: ['waiting-list'] }) }} />}
      {!lista.length ? (
        <p className="px-3 py-4 text-xs text-gray-500">Anotá a quien quiere un turno antes. Cuando se libera un horario, lo ves acá para llamarlo.</p>
      ) : (
        <ul className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
          {lista.map((w) => (
            <li key={w.id} className="px-3 py-2 flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <Link href={`/dashboard/pacientes/${w.patient?.id}`} className="text-sm font-medium text-gray-900 hover:underline truncate block">{w.patient?.apellido}, {w.patient?.nombre}</Link>
                <p className="text-[11px] text-gray-500 truncate">
                  {[w.tratamientoDeseado, w.dentist ? dentistName(w.dentist) : null, `desde ${formatDate(w.createdAt)}`].filter(Boolean).join(' · ')}
                </p>
                {w.notas && <p className="text-[11px] text-gray-500 truncate">{w.notas}</p>}
              </div>
              <button onClick={() => openModal('new-appointment', { prefillPatient: w.patient, prefillDentistId: w.dentistId ?? undefined, prefillMotivo: w.tratamientoDeseado ?? '', waitingId: w.id })}
                className="p-1.5 rounded-md text-brand-700 hover:bg-brand-50" title="Dar turno"><CalendarPlus className="w-4 h-4" /></button>
              <button onClick={() => quitar(w)} className="p-1.5 rounded-md text-gray-300 hover:text-red-600" title="Quitar"><X className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AgregarEspera({ dentists, onOk }: { dentists: any[]; onOk: () => void }) {
  const [q, setQ] = useState('')
  const [pac, setPac] = useState<any>(null)
  const [dentistId, setDentistId] = useState('')
  const [trat, setTrat] = useState('')
  const [notas, setNotas] = useState('')
  const { data } = useQuery<any>({ queryKey: ['espera-pac', q], queryFn: async () => (await api.get('/patients', { params: { q, limit: 5 } })).data, enabled: q.length >= 2 && !pac })
  const input = 'w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'
  async function guardar() {
    try { await api.post('/waiting-list', { patientId: pac.id, dentistId: dentistId || null, tratamientoDeseado: trat, notas }); toast.success('Agregado a la lista de espera'); onOk() }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo agregar') }
  }
  return (
    <div className="p-3 space-y-2 border-b border-gray-100 bg-gray-50/60">
      {pac ? (
        <div className="flex items-center justify-between text-sm"><b className="truncate">{pac.apellido}, {pac.nombre}</b><button onClick={() => setPac(null)} className="text-gray-400"><X className="w-4 h-4" /></button></div>
      ) : (
        <div>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar paciente…" className={input} />
          {(data?.data ?? []).map((p: any) => <button key={p.id} onClick={() => setPac(p)} className="block w-full text-left px-2 py-1.5 text-sm hover:bg-white rounded">{p.apellido}, {p.nombre}</button>)}
        </div>
      )}
      <input value={trat} onChange={(e) => setTrat(e.target.value)} placeholder="Qué necesita (ej: limpieza)" className={input} />
      <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={input} aria-label="Profesional">
        <option value="">Cualquier profesional</option>
        {dentists.map((d) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
      </select>
      <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Notas (ej: solo por la tarde)" className={input} />
      <button onClick={guardar} disabled={!pac} className={cn('w-full py-1.5 bg-brand-600 text-white text-sm rounded-lg disabled:opacity-50')}>Agregar</button>
    </div>
  )
}

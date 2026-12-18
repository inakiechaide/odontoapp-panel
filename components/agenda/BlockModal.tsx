'use client'
import { DateInput, TimeInput } from '@/components/ui/DateTime'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { X, Lock } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useUIStore } from '@/stores/ui.store'
import { useDentists, dentistName } from '@/hooks/useCatalog'
import { ymd } from '@/lib/utils'

const MOTIVOS = ['Almuerzo', 'Vacaciones', 'Congreso / curso', 'Trámite personal']

// Bloquear la agenda de un profesional (almuerzo, vacaciones, congresos…)
export function BlockModal() {
  const { closeModal, modalData } = useUIStore()
  const qc = useQueryClient()
  const { data: dentists } = useDentists()
  const md = modalData as { dentistId?: string; date?: string }
  const [dentistId, setDentistId] = useState(md.dentistId && md.dentistId !== 'ALL' ? md.dentistId : '')
  const [desde, setDesde] = useState(md.date ?? ymd())
  const [hasta, setHasta] = useState(md.date ?? ymd())
  const [todoElDia, setTodoElDia] = useState(false)
  const [horaIni, setHoraIni] = useState('13:00')
  const [horaFin, setHoraFin] = useState('14:00')
  const [motivo, setMotivo] = useState('')
  const [saving, setSaving] = useState(false)

  async function guardar() {
    if (!dentistId) return toast.error('Elegí el profesional')
    const ini = new Date(`${desde}T${todoElDia ? '00:00' : horaIni}:00`)
    const fin = new Date(`${hasta}T${todoElDia ? '23:59' : horaFin}:00`)
    if (isNaN(ini.getTime()) || isNaN(fin.getTime()) || fin <= ini) return toast.error('Revisá las fechas y horarios')
    setSaving(true)
    try {
      await api.post('/schedule-blocks', {
        dentistId, fechaInicio: ini.toISOString(), fechaFin: fin.toISOString(),
        motivo: motivo.trim() || undefined, tipo: todoElDia ? 'DIA_COMPLETO' : 'PERSONAL',
      })
      toast.success('Horario bloqueado')
      qc.invalidateQueries({ queryKey: ['agenda'] })
      qc.invalidateQueries({ queryKey: ['slots'] })
      closeModal()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo bloquear')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={closeModal}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2"><Lock className="w-4 h-4" /> Bloquear horario</h2>
          <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Profesional</label>
            <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={input}>
              <option value="">Elegí un profesional</option>
              {dentists?.map((d) => <option key={d.id} value={d.id}>{dentistName(d)}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Desde</label>
              <DateInput value={desde} onChange={(e) => { setDesde(e.target.value); if (e.target.value > hasta) setHasta(e.target.value) }} className={input} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Hasta</label>
              <DateInput value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={input} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={todoElDia} onChange={(e) => setTodoElDia(e.target.checked)} className="rounded" />
            Todo el día {desde !== hasta && '(todos los días del rango)'}
          </label>
          {!todoElDia && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Hora inicio</label>
                <TimeInput value={horaIni} onChange={(e) => setHoraIni(e.target.value)} className={input} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Hora fin</label>
                <TimeInput value={horaFin} onChange={(e) => setHoraFin(e.target.value)} className={input} />
              </div>
            </div>
          )}
          {!todoElDia && desde !== hasta && (
            <p className="text-xs text-amber-700">Se bloquea en un solo tramo: desde el {desde} a las {horaIni} hasta el {hasta} a las {horaFin}.</p>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Motivo</label>
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={input} placeholder="Opcional" />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {MOTIVOS.map((m) => (
                <button key={m} type="button" onClick={() => setMotivo(m)} className="px-2.5 py-1 rounded-full border border-gray-200 text-xs text-gray-600 hover:bg-gray-50">{m}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-200">
          <button onClick={closeModal} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
          <button onClick={guardar} disabled={saving} className="px-5 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg hover:bg-gray-800 disabled:opacity-60">
            {saving ? 'Guardando…' : 'Bloquear'}
          </button>
        </div>
      </div>
    </div>
  )
}

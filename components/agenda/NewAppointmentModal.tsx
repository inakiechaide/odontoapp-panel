'use client'
import { DateInput, TimeInput } from '@/components/ui/DateTime'
import { useState, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { X, Search, Clock, User, Calendar, Stethoscope, FileText, UserPlus, ArrowLeft, AlertTriangle, MessageCircle, ClipboardList } from 'lucide-react'
import { toast } from 'sonner'
import { addMinutes, parseISO, format } from 'date-fns'
import { es } from 'date-fns/locale'
import api from '@/lib/api'
import { ChipsFecha } from './TurnoRapido'
import { useUIStore } from '@/stores/ui.store'
import { useCreateAppointment, useSlots, useAgenda } from '@/hooks/useAppointments'
import { useCreatePatient } from '@/hooks/useData'
import { useDentists, dentistName, useTreatmentsCatalog, useObrasSociales, useClinic } from '@/hooks/useCatalog'
import { PatientForm } from '@/components/patients/PatientForm'
import { cn, FREE_STATUSES, ymd } from '@/lib/utils'

interface Patient {
  id: string
  nombre: string
  apellido: string
  telefonoWhatsapp: string | null
  obraSocial: string | null
  alergias?: string[]
}

const DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120]

function splitPrefill(iso?: string): { fecha: string; hora: string } {
  if (!iso) return { fecha: '', hora: '' }
  const d = new Date(iso)
  if (isNaN(d.getTime())) return { fecha: '', hora: '' }
  const pad = (n: number) => String(n).padStart(2, '0')
  return { fecha: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hora: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

// Si lo buscado es un DNI lo usa como DNI; si no, lo parte en nombre / apellido.
function prefillFromSearch(q: string) {
  const t = q.trim()
  if (!t) return {}
  if (/^\d{7,8}$/.test(t)) return { dni: t }
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
  const parts = t.split(/\s+/).map(cap)
  return { nombre: parts[0] ?? '', apellido: parts.slice(1).join(' ') }
}

export function NewAppointmentModal() {
  const { closeModal, selectedDentistId, modalData } = useUIStore()
  const createAppointment = useCreateAppointment()
  const createPatient = useCreatePatient()
  const queryClient = useQueryClient()
  const md = modalData as any
  const prefill = useMemo(() => splitPrefill(md?.prefillDate), [md])
  const prefillPatient: Patient | null = md?.prefillPatient ?? null

  const [step, setStep] = useState<'patient' | 'newPatient' | 'details'>(prefillPatient ? 'details' : 'patient')
  const [search, setSearch] = useState('')
  const [debounced] = useDebounce(search, 300)
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(prefillPatient)
  const [newPatientDefaults, setNewPatientDefaults] = useState<any>({})
  const [dentistId, setDentistId] = useState('')
  const [fecha, setFecha] = useState(md?.prefillFecha || prefill.fecha || ymd(new Date()))
  const [hora, setHora] = useState(prefill.hora)
  const [duracionMin, setDuracionMin] = useState(30)
  const [tipoTratamiento, setTipoTratamiento] = useState('')
  const [motivoConsulta, setMotivoConsulta] = useState<string>(md?.prefillMotivo ?? '')
  const [enviarConfirmacion, setEnviarConfirmacion] = useState(!!prefillPatient?.telefonoWhatsapp || !prefillPatient)
  const [sobreturno, setSobreturno] = useState(false)

  const { data: dentists } = useDentists()
  const { data: tratamientos } = useTreatmentsCatalog()
  const { label: osLabel } = useObrasSociales()
  const { data: clinic } = useClinic()

  useEffect(() => {
    if (prefill.fecha) setFecha(prefill.fecha)
    if (prefill.hora) setHora(prefill.hora)
  }, [prefill.fecha, prefill.hora])

  useEffect(() => {
    const fromSlot = md?.prefillDentistId
    if (fromSlot && fromSlot !== 'ALL') setDentistId(fromSlot)
    else if (selectedDentistId && selectedDentistId !== 'ALL') setDentistId(selectedDentistId)
    else if (dentists?.length === 1) setDentistId(dentists[0].id)
  }, [md, selectedDentistId, dentists])

  const { data: patients, isLoading: searchingPatients } = useQuery<Patient[]>({
    queryKey: ['patients-search', debounced],
    queryFn: async () => {
      const res = await api.get('/patients', { params: { q: debounced || undefined, limit: 30 } })
      const body = res.data
      return (Array.isArray(body) ? body : body?.data ?? body?.items ?? []) as Patient[]
    },
    enabled: step === 'patient',
  })

  const fechaObj = useMemo(() => (fecha ? new Date(`${fecha}T00:00:00`) : null), [fecha])
  const { data: slots, isLoading: loadingSlots } = useSlots(dentistId, fechaObj, duracionMin)
  const { data: agendaDia } = useAgenda(fechaObj ? dentistId : '', fechaObj ?? new Date())

  // Aviso de sobreturno / horario bloqueado
  const choque = useMemo(() => {
    if (!agendaDia || !fecha || !hora) return null
    const ini = new Date(`${fecha}T${hora}:00`)
    const fin = addMinutes(ini, duracionMin)
    const turno = (agendaDia.turnosExistentes ?? []).find((t: any) =>
      !FREE_STATUSES.includes(t.status) && parseISO(t.start) < fin && parseISO(t.end) > ini)
    if (turno) return { tipo: 'turno' as const, texto: `Se superpone con el turno de ${turno.patientNombre} (${format(parseISO(turno.start), 'HH:mm')}).` }
    const bloq = ((agendaDia as any).bloqueos ?? []).find((b: any) => parseISO(b.start) < fin && parseISO(b.end) > ini)
    if (bloq) return { tipo: 'bloqueo' as const, texto: `Ese horario está bloqueado${bloq.motivo ? ` (${bloq.motivo})` : ''}.` }
    return null
  }, [agendaDia, fecha, hora, duracionMin])

  useEffect(() => { setSobreturno(false) }, [fecha, hora, duracionMin, dentistId])

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatient(patient)
    setEnviarConfirmacion(!!patient.telefonoWhatsapp)
    setStep('details')
  }

  const handleCreatePatient = async (data: Record<string, unknown>) => {
    try {
      const p: any = await createPatient.mutateAsync(data as any)
      queryClient.invalidateQueries({ queryKey: ['patients-search'] })
      toast.success('Paciente creado')
      handleSelectPatient({
        id: p.id, nombre: p.nombre, apellido: p.apellido,
        telefonoWhatsapp: p.telefonoWhatsapp ?? null, obraSocial: p.obraSocial ?? null, alergias: p.alergias ?? [],
      })
    } catch (err: any) {
      const msg = err?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo crear el paciente')
    }
  }

  async function mandarConfirmacion(fechaHora: Date) {
    if (!selectedPatient?.telefonoWhatsapp) return
    const prof = dentists?.find((d) => d.id === dentistId)
    const lugar = clinic?.nombre ? ` en ${clinic.nombre}` : ''
    const dir = clinic?.direccion ? ` (${clinic.direccion})` : ''
    const message = `Hola ${selectedPatient.nombre}! Te confirmamos tu turno${lugar} el ${format(fechaHora, "EEEE d/MM 'a las' HH:mm", { locale: es })} hs con ${dentistName(prof)}${dir}. Si no podés asistir, avisanos por este medio. ¡Te esperamos! 🦷`
    try {
      await api.post('/whatsapp/send', { phone: selectedPatient.telefonoWhatsapp, message })
      toast.success('Confirmación enviada por WhatsApp')
    } catch {
      toast.error('El turno se creó, pero no se pudo enviar el WhatsApp')
    }
  }

  const handleSubmit = async () => {
    if (!selectedPatient || !dentistId || !fecha || !hora) {
      toast.error('Completá profesional, fecha y horario')
      return
    }
    if (choque && !sobreturno) {
      toast.error(choque.tipo === 'turno' ? 'Ese horario está ocupado: marcá "Dar sobreturno" o elegí otro' : 'Ese horario está bloqueado: marcá "Dar turno igual" o elegí otro')
      return
    }
    const fechaHora = new Date(`${fecha}T${hora}:00`)
    try {
      await createAppointment.mutateAsync({
        patientId: selectedPatient.id,
        dentistId,
        fechaHora: fechaHora.toISOString(),
        duracionMin,
        motivoConsulta: motivoConsulta || undefined,
        tipoTratamiento: tipoTratamiento.trim() || undefined,
        sobreturno: sobreturno || undefined,
        confirmado: true,
      } as any)
      toast.success('Turno creado')
      if (md?.waitingId) {
        await api.put(`/waiting-list/${md.waitingId}`, { status: 'ASIGNADO' }).catch(() => {})
        queryClient.invalidateQueries({ queryKey: ['waiting-list'] })
      }
      if (enviarConfirmacion) await mandarConfirmacion(fechaHora)
      closeModal()
    } catch (e: any) {
      const msg = e?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'No se pudo crear el turno')
    }
  }

  const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300'
  const title = step === 'patient' ? 'Seleccionar paciente' : step === 'newPatient' ? 'Nuevo paciente' : 'Nuevo turno'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={closeModal}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {step === 'patient' && (
            <div>
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input type="text" placeholder="Buscar por nombre, apellido, DNI o teléfono…" value={search}
                  onChange={(e) => setSearch(e.target.value)} autoFocus
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300" />
              </div>
              <button type="button" onClick={() => { setNewPatientDefaults(prefillFromSearch(search)); setStep('newPatient') }}
                className="w-full mb-4 flex items-center gap-3 p-3 rounded-lg border border-dashed border-brand-300 text-brand-700 hover:bg-brand-50/60">
                <div className="w-9 h-9 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0"><UserPlus className="w-4 h-4 text-brand-600" /></div>
                <span className="text-sm font-medium truncate">{search.trim() ? `Agregar nuevo paciente "${search.trim()}"` : 'Agregar nuevo paciente'}</span>
              </button>
              {searchingPatients ? (
                <p className="text-sm text-gray-400 text-center py-8">Cargando pacientes…</p>
              ) : patients && patients.length > 0 ? (
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {patients.map((patient) => (
                    <button key={patient.id} onClick={() => handleSelectPatient(patient)}
                      className="w-full text-left p-3 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50/40">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0"><User className="w-4 h-4 text-brand-600" /></div>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{patient.nombre} {patient.apellido}</p>
                          <p className="text-xs text-gray-500 truncate">
                            {osLabel(patient.obraSocial)}{patient.telefonoWhatsapp ? ` · ${patient.telefonoWhatsapp}` : ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 text-center py-6">No se encontraron pacientes</p>
              )}
            </div>
          )}

          {step === 'newPatient' && (
            <div className="space-y-3">
              <button type="button" onClick={() => setStep('patient')} className="inline-flex items-center gap-1.5 text-xs text-brand-600 hover:text-brand-700 font-medium">
                <ArrowLeft className="w-3.5 h-3.5" /> Volver a buscar
              </button>
              <PatientForm compact defaultValues={newPatientDefaults} onSubmit={handleCreatePatient}
                isLoading={createPatient.isPending} submitLabel="Crear y continuar" onCancel={() => setStep('patient')} />
              <p className="text-xs text-gray-400">El resto de la ficha se completa después desde Pacientes.</p>
            </div>
          )}

          {step === 'details' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-brand-50/60 rounded-lg border border-brand-100">
                <div className="w-9 h-9 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0"><User className="w-4 h-4 text-brand-600" /></div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900 truncate">{selectedPatient?.nombre} {selectedPatient?.apellido}</p>
                  <p className="text-xs text-gray-500 truncate">{osLabel(selectedPatient?.obraSocial)}</p>
                </div>
                <button onClick={() => setStep('patient')} className="text-xs text-brand-600 hover:text-brand-700 font-medium">Cambiar</button>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><Stethoscope className="w-4 h-4 text-gray-400" /> Profesional</label>
                <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={input}>
                  <option value="">Elegí un profesional</option>
                  {dentists?.map((d) => <option key={d.id} value={d.id}>Dr/a. {dentistName(d)}</option>)}
                </select>
              </div>

              <ChipsFecha value={fecha} onPick={setFecha} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><Calendar className="w-4 h-4 text-gray-400" /> Fecha</label>
                  <DateInput value={fecha} onChange={(e) => setFecha(e.target.value)} className={input} />
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><Clock className="w-4 h-4 text-gray-400" /> Duración</label>
                  <select value={duracionMin} onChange={(e) => setDuracionMin(Number(e.target.value))} className={input}>
                    {DURATIONS.map((d) => <option key={d} value={d}>{d} minutos</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><Clock className="w-4 h-4 text-gray-400" /> Horario</label>
                <TimeInput value={hora} step={300} onChange={(e) => setHora(e.target.value)} className={cn(input, 'mb-2')} />
                {choque && (
                  <div className={cn('mb-2 p-2.5 rounded-lg border text-sm', choque.tipo === 'turno' ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-red-50 border-red-200 text-red-800')}>
                    <p className="flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" /> {choque.texto}</p>
                    <label className="flex items-center gap-2 mt-1.5 font-medium">
                      <input type="checkbox" checked={sobreturno} onChange={(e) => setSobreturno(e.target.checked)} className="rounded" />
                      {choque.tipo === 'turno' ? 'Dar sobreturno' : 'Dar turno igual'}
                    </label>
                  </div>
                )}
                {!fecha || !dentistId ? (
                  <p className="text-xs text-gray-400">Elegí profesional y fecha para ver horarios disponibles</p>
                ) : loadingSlots ? (
                  <p className="text-xs text-gray-400">Cargando horarios…</p>
                ) : slots && slots.length > 0 ? (
                  <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-40 overflow-y-auto">
                    {slots.filter((s: any) => s.disponible !== false).map((slot: any) => {
                      const slotHora = slot.horaDisplay ?? slot.hora ?? slot
                      return (
                        <button key={slotHora} type="button" onClick={() => setHora(slotHora)}
                          className={cn('px-2 py-1.5 text-xs rounded-lg border', hora === slotHora ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:border-brand-300 hover:bg-brand-50')}>
                          {slotHora}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-amber-600">No hay horarios libres ese día</p>
                )}
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><ClipboardList className="w-4 h-4 text-gray-400" /> Tratamiento</label>
                <input list="tratamientos-catalogo" value={tipoTratamiento} onChange={(e) => setTipoTratamiento(e.target.value)}
                  placeholder="Ej: Control, limpieza, conducto…" className={input} />
                <datalist id="tratamientos-catalogo">
                  {tratamientos?.map((t) => <option key={t.id} value={t.nombre} />)}
                </datalist>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1.5"><FileText className="w-4 h-4 text-gray-400" /> Motivo de la consulta</label>
                <input type="text" placeholder="Ej: dolor en molar superior" value={motivoConsulta} onChange={(e) => setMotivoConsulta(e.target.value)} className={input} />
              </div>

              <label className={cn('flex items-center gap-2 text-sm p-2.5 rounded-lg border', selectedPatient?.telefonoWhatsapp ? 'border-green-200 bg-green-50/60 text-green-800' : 'border-gray-200 text-gray-400')}>
                <input type="checkbox" checked={enviarConfirmacion && !!selectedPatient?.telefonoWhatsapp}
                  disabled={!selectedPatient?.telefonoWhatsapp} onChange={(e) => setEnviarConfirmacion(e.target.checked)} className="rounded" />
                <MessageCircle className="w-4 h-4" />
                {selectedPatient?.telefonoWhatsapp ? 'Enviar confirmación por WhatsApp' : 'El paciente no tiene WhatsApp cargado'}
              </label>
            </div>
          )}
        </div>

        {step === 'details' && (
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-gray-200">
            <button onClick={closeModal} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
            <button onClick={handleSubmit} disabled={createAppointment.isPending}
              className="px-5 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-60">
              {createAppointment.isPending ? 'Creando…' : 'Crear turno'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

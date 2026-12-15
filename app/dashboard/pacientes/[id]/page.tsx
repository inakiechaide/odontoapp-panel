'use client'

import { useCallback, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Phone, Shield, Edit2, CalendarPlus, FileSignature, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { usePatient, useUpdatePatient } from '@/hooks/useData'
import { useAppointments } from '@/hooks/useAppointments'
import { useObrasSociales, useClinic } from '@/hooks/useCatalog'
import { useUIStore } from '@/stores/ui.store'
import { cn, edad, formatDate, formatDateTime, money, STATUS_COLORS, STATUS_LABELS, waLink } from '@/lib/utils'
import { PatientForm } from '@/components/patients/PatientForm'
import { AnamnesisTab, AlertBanner, alertasDe, useAnamnesis } from '@/components/patients/anamnesis'
import { EvolucionesTab } from '@/components/patients/EvolucionesTab'
import { TratamientosTab } from '@/components/patients/TratamientosTab'
import { CuentaTab } from '@/components/patients/CuentaTab'
import { OdontogramaTab } from '@/components/patients/OdontogramaTab'
import { EstudiosTab } from '@/components/patients/EstudiosTab'

type Tab = 'datos' | 'anamnesis' | 'historia' | 'turnos' | 'tratamientos' | 'cuenta' | 'estudios' | 'odontograma'

const TABS: { id: Tab; label: string }[] = [
  { id: 'datos', label: 'Datos' },
  { id: 'anamnesis', label: 'Anamnesis' },
  { id: 'historia', label: 'Historia clínica' },
  { id: 'odontograma', label: 'Odontograma' },
  { id: 'tratamientos', label: 'Tratamientos' },
  { id: 'cuenta', label: 'Presupuestos y pagos' },
  { id: 'turnos', label: 'Turnos' },
  { id: 'estudios', label: 'Estudios y fotos' },
]

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function PatientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [tab, setTab] = useState<Tab>('datos')
  const [editing, setEditing] = useState(false)
  const [odoDirty, setOdoDirty] = useState(false)
  const openModal = useUIStore((s) => s.openModal)

  const isValidUUID = UUID_REGEX.test(id ?? '')
  const { data: patient, isLoading } = usePatient(isValidUUID ? id : '')
  const updatePatient = useUpdatePatient(id)
  const { data: appointments } = useAppointments(isValidUUID ? ({ patientId: id, limit: 100 } as any) : ({} as any))
  const { data: anam } = useAnamnesis(isValidUUID ? id : '')
  const { label: osLabel } = useObrasSociales()
  const { data: clinic } = useClinic()
  const onDirtyChange = useCallback((d: boolean) => setOdoDirty(d), [])

  const p: any = patient
  const alertas = useMemo(() => alertasDe(anam?.vigente?.data, p?.alergias), [anam, p])

  if (!isValidUUID) return (
    <div className="p-8 text-center text-gray-400">
      <p className="text-lg mb-2">ID de paciente inválido</p>
      <Link href="/dashboard/pacientes" className="text-brand-600 underline">← Volver</Link>
    </div>
  )
  if (isLoading) return <div className="p-8 text-center text-gray-400">Cargando…</div>
  if (!patient) return (
    <div className="p-8 text-center text-gray-400">
      <p className="mb-2">Paciente no encontrado</p>
      <Link href="/dashboard/pacientes" className="text-brand-600 underline">← Volver</Link>
    </div>
  )

  const appts = [...(appointments?.data ?? [])].sort((a: any, b: any) => b.fechaHora.localeCompare(a.fechaHora))
  const resumen = p.resumen ?? {}
  const anios = edad(p.fechaNacimiento)
  const wa = waLink(p.telefonoWhatsapp)

  const cambiarTab = (t: Tab) => {
    if (tab === 'odontograma' && odoDirty && t !== 'odontograma' &&
      !window.confirm('Tenés cambios sin guardar en el odontograma. ¿Salir igual y perderlos?')) return
    if (t !== 'odontograma') setOdoDirty(false)
    setTab(t)
  }

  const handleSave = async (data: Record<string, unknown>) => {
    try {
      await updatePatient.mutateAsync(data as any)
      setEditing(false)
      toast.success('Datos del paciente actualizados')
    } catch (err: any) {
      const msg = err?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'Error al guardar')
    }
  }

  const darTurno = () => openModal('new-appointment', {
    prefillPatient: {
      id: p.id, nombre: p.nombre, apellido: p.apellido,
      telefonoWhatsapp: p.telefonoWhatsapp ?? null, obraSocial: p.obraSocial ?? null, alergias: p.alergias ?? [],
    },
  })

  const dato = (label: string, value?: string | null) => (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-gray-400 font-medium">{label}</span>
      <span className="text-sm text-gray-800">{value || '—'}</span>
    </div>
  )

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3 sm:gap-4">
        <Link href="/dashboard/pacientes" className="p-1.5 sm:p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 mt-0.5 sm:mt-1" aria-label="Volver">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="w-14 h-14 rounded-full bg-brand-100 hidden sm:flex items-center justify-center text-xl font-bold text-brand-700 flex-shrink-0">
          {p.nombre[0]}{p.apellido[0]}
        </div>
        <div className="flex-1 min-w-0 sm:min-w-[220px]">
          <h1 className="text-xl font-bold text-gray-900">
            {p.nombre} {p.apellido}
            {anios != null && <span className="ml-2 text-base font-normal text-gray-500">{anios} años</span>}
          </h1>
          <div className="flex items-center gap-3 mt-1 flex-wrap text-sm">
            <span className="flex items-center gap-1 text-brand-600">
              <Shield className="w-3.5 h-3.5" /> {osLabel(p.obraSocial)}{p.nroAfiliado ? ` · ${p.nroAfiliado}` : ''}{p.planObraSocial ? ` · Plan ${p.planObraSocial}` : ''}
            </span>
            {p.telefonoWhatsapp && (
              wa
                ? <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-gray-500 hover:text-green-700"><MessageCircle className="w-3.5 h-3.5" />{p.telefonoWhatsapp}</a>
                : <span className="flex items-center gap-1 text-gray-500"><Phone className="w-3.5 h-3.5" />{p.telefonoWhatsapp}</span>
            )}
            {p.dni && <span className="text-gray-500">DNI {p.dni}</span>}
          </div>
          <div className="flex flex-wrap gap-x-3 sm:gap-x-4 gap-y-0.5 mt-2 text-xs text-gray-500">
            <span>Última visita: <b className="text-gray-700">{resumen.ultimaVisita ? formatDate(resumen.ultimaVisita) : 'sin visitas'}</b></span>
            <span>Próximo turno: <b className="text-gray-700">{resumen.proximoTurno ? formatDateTime(resumen.proximoTurno) : 'no tiene'}</b></span>
            <span>Saldo: <b className={cn(resumen.saldo > 0 ? 'text-red-700' : 'text-gray-700')}>{resumen.saldo > 0 ? `debe ${money(resumen.saldo)}` : resumen.saldo < 0 ? `a favor ${money(-resumen.saldo)}` : money(0)}</b></span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button onClick={darTurno} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">
            <CalendarPlus className="w-4 h-4" /> Dar turno
          </button>
          {clinic?.recetaUrl && (
            <a href={clinic.recetaUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">
              <FileSignature className="w-4 h-4" /> Receta electrónica
            </a>
          )}
        </div>
      </div>

      <AlertBanner alertas={alertas} />

      {/* Pestañas */}
      <div className="flex gap-1 border-b border-gray-200 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.id} onClick={(e) => { cambiarTab(t.id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }}
            className={cn('px-3 sm:px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors',
              tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'datos' && (
        editing ? (
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <PatientForm defaultValues={patient} excludeId={p.id} onSubmit={handleSave} isLoading={updatePatient.isPending}
              submitLabel="Guardar cambios" onCancel={() => setEditing(false)} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
                <Edit2 className="w-3.5 h-3.5" /> Editar datos
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-2 gap-4">
                {dato('Nombre', p.nombre)}
                {dato('Apellido', p.apellido)}
                {dato('DNI', p.dni)}
                {dato('CUIL', p.cuil)}
                {dato('Fecha de nacimiento', p.fechaNacimiento ? `${formatDate(p.fechaNacimiento.slice(0, 10))}${anios != null ? ` (${anios})` : ''}` : null)}
                {dato('Email', p.email)}
                {dato('WhatsApp', p.telefonoWhatsapp)}
                {dato('Dirección', [p.direccion, p.localidad, p.provincia].filter(Boolean).join(', '))}
              </div>
              <div className="space-y-4">
                <div className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-2 gap-4">
                  {dato('Obra social', osLabel(p.obraSocial))}
                  {dato('Nro de afiliado', p.nroAfiliado)}
                  {dato('Plan', p.planObraSocial)}
                </div>
                {p.notasMedicas && (
                  <div className="bg-white rounded-xl border border-gray-200 p-4">
                    <p className="font-semibold text-gray-700 text-sm mb-1">Notas (registro anterior)</p>
                    <p className="text-sm text-gray-600 whitespace-pre-wrap">{p.notasMedicas}</p>
                  </div>
                )}
                <p className="text-xs text-gray-400">Alta: {formatDateTime(p.createdAt)}</p>
              </div>
            </div>
          </div>
        )
      )}

      {tab === 'anamnesis' && <AnamnesisTab patientId={id} alergiasFicha={p.alergias} />}
      {tab === 'historia' && <EvolucionesTab patientId={id} />}
      {tab === 'odontograma' && <OdontogramaTab patientId={id} onDirtyChange={onDirtyChange} />}
      {tab === 'tratamientos' && <TratamientosTab patientId={id} />}
      {tab === 'cuenta' && <CuentaTab patientId={id} />}
      {tab === 'estudios' && <EstudiosTab patientId={id} />}

      {tab === 'turnos' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {appts.length === 0 ? (
            <div className="p-8 text-center text-gray-400">Sin turnos registrados</div>
          ) : (
            <>
            <div className="md:hidden divide-y divide-gray-100">
              {appts.map((a: any) => (
                <button key={a.id} onClick={() => openModal('appointment-detail', { appointmentId: a.id })} className="w-full text-left px-4 py-3 hover:bg-gray-50">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-gray-800">{formatDateTime(a.fechaHora)}</p>
                    <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium border flex-shrink-0', (STATUS_COLORS as any)[a.status] ?? 'bg-gray-100 text-gray-600')}>
                      {(STATUS_LABELS as any)[a.status] ?? a.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {a.tipoTratamiento || 'Consulta'}{a.dentist?.user ? ` · ${a.dentist.user.nombre} ${a.dentist.user.apellido}` : ''}
                  </p>
                  {(a.canceladoMotivo || a.motivoConsulta) && <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{a.canceladoMotivo || a.motivoConsulta}</p>}
                </button>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm min-w-[760px]">
              <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                <th className="text-left px-5 py-3">Fecha y hora</th><th className="text-left px-4 py-3">Profesional</th>
                <th className="text-left px-4 py-3">Tratamiento</th><th className="text-left px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">Observación</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {appts.map((a: any) => (
                  <tr key={a.id} className="hover:bg-gray-50 align-top cursor-pointer" onClick={() => openModal('appointment-detail', { appointmentId: a.id })}>
                    <td className="px-5 py-3 text-gray-700 font-medium whitespace-nowrap">{formatDateTime(a.fechaHora)}</td>
                    <td className="px-4 py-3 text-gray-600">{a.dentist?.user ? `${a.dentist.user.nombre} ${a.dentist.user.apellido}` : '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{a.tipoTratamiento || 'Consulta'}</td>
                    <td className="px-4 py-3">
                      <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium border', (STATUS_COLORS as any)[a.status] ?? 'bg-gray-100 text-gray-600')}>
                        {(STATUS_LABELS as any)[a.status] ?? a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600 text-xs whitespace-pre-wrap break-words max-w-[260px]">{a.canceladoMotivo || a.motivoConsulta || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

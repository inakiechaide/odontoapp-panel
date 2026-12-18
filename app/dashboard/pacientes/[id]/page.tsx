'use client'
import { SkeletonPage } from '@/components/ui/Skeleton'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft, Phone, Shield, Edit2, CalendarPlus, FileSignature, MessageCircle, Stethoscope, FileText, Camera,
  AlertCircle, ChevronRight, CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePatient, useUpdatePatient } from '@/hooks/useData'
import { useAppointments } from '@/hooks/useAppointments'
import { useObrasSociales, useClinic } from '@/hooks/useCatalog'
import { usePlan, useConsents, useAttachments, useEvolutions, subirArchivo, comprimirImagen, useRefreshPatient } from '@/hooks/useClinical'
import { useUIStore } from '@/stores/ui.store'
import { ATTENDED_STATUSES, FREE_STATUSES, cn, edad, formatDate, formatDateTime, money, STATUS_COLORS, STATUS_LABELS, waLink } from '@/lib/utils'
import { PatientForm } from '@/components/patients/PatientForm'
import { AnamnesisTab, AnamnesisResumen, AlertBanner, alertasDe, anamnesisVencida, useAnamnesis } from '@/components/patients/anamnesis'
import { CuentaTab } from '@/components/patients/CuentaTab'
import { OdontogramaTab } from '@/components/patients/OdontogramaTab'
import { Periodontograma } from '@/components/clinical/Periodontograma'
import { PlanTratamiento, piezasDe } from '@/components/clinical/PlanTratamiento'
import { HistoriaClinica, CAT_INICIAL } from '@/components/clinical/HistoriaClinica'
import { DocumentosModal } from '@/components/clinical/Documents'
import { DarTurnoRapido } from '@/components/agenda/TurnoRapido'

type Tab = 'resumen' | 'clinica' | 'historia' | 'anamnesis' | 'admin'
const TABS: { id: Tab; label: string; corto: string }[] = [
  { id: 'resumen', label: 'Resumen', corto: 'Resumen' },
  { id: 'clinica', label: 'Clínica', corto: 'Clínica' },
  { id: 'historia', label: 'Historia clínica', corto: 'Historia' },
  { id: 'anamnesis', label: 'Anamnesis', corto: 'Anamnesis' },
  { id: 'admin', label: 'Administración', corto: 'Admin.' },
]
// Compatibilidad con enlaces viejos (?tab=odontograma, etc.)
const TAB_ALIAS: Record<string, Tab> = {
  datos: 'admin', turnos: 'admin', cuenta: 'admin', tratamientos: 'clinica', odontograma: 'clinica', estudios: 'historia',
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const esHoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()

export default function PatientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const user = useUIStore((s) => s.user)
  const tabKey = `odontoapp_ficha_tab_${user?.id ?? 'x'}`
  const [tab, setTab] = useState<Tab>('resumen')
  const [odoDirty, setOdoDirty] = useState(false)
  const [docs, setDocs] = useState(false)
  const openModal = useUIStore((s) => s.openModal)
  const fotoRef = useRef<HTMLInputElement>(null)

  const isValidUUID = UUID_REGEX.test(id ?? '')
  const pid = isValidUUID ? id : ''
  const { data: patient, isLoading } = usePatient(pid)
  const { data: appointments } = useAppointments(isValidUUID ? ({ patientId: id, limit: 100 } as any) : ({} as any))
  const { data: anam } = useAnamnesis(pid)
  const { data: atts } = useAttachments(pid)
  const { label: osLabel } = useObrasSociales()
  const { data: clinic } = useClinic()
  const refresh = useRefreshPatient(pid)
  const onDirtyChange = useCallback((d: boolean) => setOdoDirty(d), [])

  // Abre en la pestaña pedida por URL o en la última que usó este profesional
  useEffect(() => {
    const q = search.get('tab')
    const fromUrl = q ? ((TABS.find((t) => t.id === q)?.id ?? TAB_ALIAS[q]) as Tab | undefined) : undefined
    let saved: Tab | undefined
    try { saved = (localStorage.getItem(tabKey) as Tab) || undefined } catch { /* sin almacenamiento */ }
    const t = fromUrl ?? (saved && TABS.some((x) => x.id === saved) ? saved : undefined)
    if (t) setTab(t)
  }, [search, tabKey])

  const p: any = patient
  const alertas = useMemo(() => alertasDe(anam?.vigente?.data, p?.alergias), [anam, p])
  const foto = useMemo(() => (atts ?? []).filter((a) => a.categoria === 'Perfil' && a.url).pop(), [atts])

  if (!isValidUUID) return (
    <div className="p-8 text-center text-gray-400">
      <p className="text-lg mb-2">ID de paciente inválido</p>
      <Link href="/dashboard/pacientes" className="text-brand-600 underline">← Volver</Link>
    </div>
  )
  if (isLoading) return <SkeletonPage />
  if (!patient) return (
    <div className="p-8 text-center text-gray-400">
      <p className="mb-2">Paciente no encontrado</p>
      <Link href="/dashboard/pacientes" className="text-brand-600 underline">← Volver</Link>
    </div>
  )

  const appts = [...(appointments?.data ?? [])].sort((a: any, b: any) => b.fechaHora.localeCompare(a.fechaHora))
  const turnoHoy = appts.find((a: any) => esHoy(a.fechaHora) && !FREE_STATUSES.includes(a.status) && !ATTENDED_STATUSES.includes(a.status))
  const resumen = p.resumen ?? {}
  const anios = edad(p.fechaNacimiento)
  const wa = waLink(p.telefonoWhatsapp)
  const esRecepcion = user?.role === 'RECEPTIONIST'

  const cambiarTab = async (t: Tab) => {
    if (tab === 'clinica' && odoDirty && t !== 'clinica' &&
      !(await confirmar({ titulo: 'Cambios sin guardar en el odontograma', mensaje: 'Si salís ahora, se pierden.', aceptar: 'Salir sin guardar', cancelar: 'Quedarme', peligro: true }))) return
    if (t !== 'clinica') setOdoDirty(false)
    setTab(t)
    try { localStorage.setItem(tabKey, t) } catch { /* sin almacenamiento */ }
  }

  const darTurno = () => openModal('new-appointment', {
    prefillPatient: {
      id: p.id, nombre: p.nombre, apellido: p.apellido,
      telefonoWhatsapp: p.telefonoWhatsapp ?? null, obraSocial: p.obraSocial ?? null, alergias: p.alergias ?? [],
    },
  })

  async function subirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      await subirArchivo(p.id, await comprimirImagen(f, 600), 'Perfil', null, `perfil-${Date.now()}.jpg`)
      refresh('attachments')
      toast.success('Foto actualizada')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'No se pudo subir la foto')
    }
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <input ref={fotoRef} type="file" accept="image/*" capture="user" className="hidden" onChange={subirFoto} />
      {/* Encabezado */}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3 sm:gap-4">
        <Link href="/dashboard/pacientes" className="p-1.5 sm:p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 mt-0.5 sm:mt-1" aria-label="Volver">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <button onClick={() => fotoRef.current?.click()} title="Cambiar foto" aria-label="Cambiar foto del paciente"
          className="relative w-14 h-14 rounded-full bg-brand-100 flex items-center justify-center text-xl font-bold text-brand-700 flex-shrink-0 overflow-hidden group">
          {foto?.url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={foto.url} alt="" className="w-full h-full object-cover" />
            : <>{p.nombre[0]}{p.apellido[0]}</>}
          <span className="absolute inset-0 bg-black/40 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><Camera className="w-5 h-5" /></span>
        </button>
        <div className="flex-1 min-w-0 sm:min-w-[220px]">
          <h1 className="text-xl font-bold text-gray-900">
            {p.nombre} {p.apellido}
            {anios != null && <span className="ml-2 text-base font-normal text-gray-500">{anios} años</span>}
          </h1>
          <div className="flex items-center gap-x-3 gap-y-1 mt-1 flex-wrap text-sm">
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
          <div className="flex flex-wrap gap-x-3 sm:gap-x-4 gap-y-0.5 mt-1.5 text-xs text-gray-500">
            <span>Última visita: <b className="text-gray-700">{resumen.ultimaVisita ? formatDate(resumen.ultimaVisita) : 'sin visitas'}</b></span>
            <span>Próximo turno: <b className="text-gray-700">{resumen.proximoTurno ? formatDateTime(resumen.proximoTurno) : 'no tiene'}</b></span>
            <span>Saldo: <b className={cn(resumen.saldo > 0 ? 'text-red-700' : 'text-gray-700')}>{resumen.saldo > 0 ? `debe ${money(resumen.saldo)}` : resumen.saldo < 0 ? `a favor ${money(-resumen.saldo)}` : money(0)}</b></span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {turnoHoy && !esRecepcion && (
            <Link href={`/dashboard/atencion/${turnoHoy.id}`} className="flex items-center gap-1.5 px-4 py-2.5 bg-green-600 text-white text-sm font-semibold rounded-xl hover:bg-green-700">
              <Stethoscope className="w-4 h-4" /> Atender ({formatDateTime(turnoHoy.fechaHora).split(' ').pop()})
            </Link>
          )}
          <button onClick={darTurno} className="flex items-center gap-1.5 px-3 py-2.5 bg-brand-600 text-white text-sm font-medium rounded-xl hover:bg-brand-700">
            <CalendarPlus className="w-4 h-4" /> Dar turno
          </button>
          <button onClick={() => setDocs(true)} className="flex items-center gap-1.5 px-3 py-2.5 border border-gray-300 text-gray-700 text-sm rounded-xl hover:bg-gray-50">
            <FileText className="w-4 h-4" /> Documentos
          </button>
          {clinic?.recetaUrl && !esRecepcion && (
            <a href={clinic.recetaUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-2.5 border border-gray-300 text-gray-700 text-sm rounded-xl hover:bg-gray-50">
              <FileSignature className="w-4 h-4" /> Receta
            </a>
          )}
        </div>
      </div>

      <AlertBanner alertas={alertas} />

      {/* Pestañas */}
      <div className="grid grid-cols-5 sm:flex sm:gap-1 border-b border-gray-200">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => cambiarTab(t.id)}
            className={cn('px-0.5 sm:px-5 py-2.5 text-[12.5px] sm:text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors text-center',
              tab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            <span className="sm:hidden">{t.corto}</span><span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'resumen' && <Resumen patient={p} appts={appts} irA={cambiarTab} darTurno={darTurno} anam={anam} fotosIniciales={(atts ?? []).filter((a) => (a.categoria ?? '').startsWith(CAT_INICIAL)).length} />}
      {tab === 'clinica' && (
        <div className="space-y-4">
          <OdontogramaTab patientId={id} onDirtyChange={onDirtyChange} readOnly={esRecepcion} />
          <Periodontograma patientId={id} puedeEditar={!esRecepcion} />
          <PlanTratamiento patient={p} puedeEditar={!esRecepcion} />
          <section id="presupuestos-y-pagos" className="scroll-mt-4 space-y-2">
            <h3 className="font-semibold text-gray-900">Presupuestos y pagos</h3>
            <CuentaTab patientId={id} />
          </section>
        </div>
      )}
      {tab === 'historia' && <HistoriaClinica patient={p} />}
      {tab === 'anamnesis' && <AnamnesisTab patientId={id} alergiasFicha={p.alergias} telefono={p.telefonoWhatsapp} nombre={p.nombre} />}
      {tab === 'admin' && <Administracion patient={p} appts={appts} />}

      {docs && <DocumentosModal patient={p} appointmentId={turnoHoy?.id} onClose={() => setDocs(false)} />}
    </div>
  )
}

// ── Resumen: lo importante de un vistazo + qué falta ──────────────
function Resumen({ patient: p, appts, irA, darTurno, anam, fotosIniciales }: {
  patient: any; appts: any[]; irA: (t: Tab) => void; darTurno: () => void; anam: any; fotosIniciales: number
}) {
  const { data: plan } = usePlan(p.id)
  const { data: consents } = useConsents(p.id)
  const { data: evs } = useEvolutions(p.id)
  const abiertos = (plan ?? []).filter((i) => i.abierto)
  const ultimaEv = (evs ?? []).find((e) => !e.anulada && !e.parentId)
  const proximo = [...appts].reverse().find((a) => new Date(a.fechaHora) > new Date() && !FREE_STATUSES.includes(a.status))
  const anios = edad(p.fechaNacimiento)
  const saldo = p.resumen?.saldo ?? 0

  const avisos: { texto: string; accion?: () => void; nivel: 'alto' | 'medio' }[] = []
  const v = anam?.vigente
  if (!v) avisos.push({ texto: 'Falta la anamnesis', accion: () => irA('anamnesis'), nivel: 'alto' })
  else if (v.origen === 'PACIENTE' && v.revisada === false) avisos.push({ texto: 'Anamnesis completada por el paciente: falta revisarla', accion: () => irA('anamnesis'), nivel: 'alto' })
  else if (anamnesisVencida(v)) avisos.push({ texto: 'La anamnesis tiene más de un año', accion: () => irA('anamnesis'), nivel: 'medio' })
  const sinConsent = abiertos.filter((i) => i.requiereConsentimiento && i.consentimiento?.estado !== 'FIRMADO')
  if (sinConsent.length) avisos.push({ texto: `Falta consentimiento firmado: ${sinConsent.map((i) => i.nombre).join(', ')}`, accion: () => irA('clinica'), nivel: 'alto' })
  const pendFirma = (consents ?? []).filter((c) => c.estado === 'PENDIENTE' && new Date(c.tokenExpira) > new Date()).length
  if (pendFirma) avisos.push({ texto: `${pendFirma} consentimiento${pendFirma > 1 ? 's' : ''} enviado${pendFirma > 1 ? 's' : ''} sin firmar`, accion: () => irA('historia'), nivel: 'medio' })
  if (anios != null && anios < 18 && !p.tutorNombre) avisos.push({ texto: 'Es menor de edad y no tiene cargado el adulto responsable', accion: () => irA('admin'), nivel: 'alto' })
  if (abiertos.length && !proximo) avisos.push({ texto: `Tiene ${abiertos.length} tratamiento${abiertos.length > 1 ? 's' : ''} pendiente${abiertos.length > 1 ? 's' : ''} y no tiene próximo turno`, accion: darTurno, nivel: 'medio' })
  if (saldo > 0) avisos.push({ texto: `Debe ${money(saldo)}`, accion: () => irA('admin'), nivel: 'medio' })
  if (!fotosIniciales && (evs?.length ?? 0) <= 1) avisos.push({ texto: 'No tiene fotos iniciales', accion: () => irA('historia'), nivel: 'medio' })
  if (!p.telefonoWhatsapp) avisos.push({ texto: 'Falta el WhatsApp (no le llegan recordatorios)', accion: () => irA('admin'), nivel: 'medio' })
  if (!p.contactoEmergenciaTel) avisos.push({ texto: 'Falta un contacto de emergencia', accion: () => irA('admin'), nivel: 'medio' })

  const medic: string[] = Array.isArray(p.medicacionActual) ? p.medicacionActual.filter(Boolean) : []
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {(p.notasMedicas || medic.length > 0) && (
        <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-4 lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 className="font-semibold text-gray-900 text-sm">Notas del paciente</h3>
            <button onClick={() => irA('admin')} className="text-xs text-brand-700 hover:underline">Editar</button>
          </div>
          {p.notasMedicas && <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{p.notasMedicas}</p>}
          {medic.length > 0 && <p className="text-sm text-gray-700 mt-2"><b>Medicación:</b> {medic.join(', ')}</p>}
        </div>
      )}
      <div className="bg-white rounded-xl border border-gray-200 p-4 lg:col-span-2">
        <h3 className="font-semibold text-gray-900 text-sm mb-2">Pendientes</h3>
        {avisos.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-green-700"><CheckCircle2 className="w-4 h-4" /> Todo al día</p>
        ) : (
          <ul className="space-y-1">
            {avisos.map((a) => (
              <li key={a.texto}>
                <button onClick={a.accion} className="w-full flex items-center gap-2 text-left text-sm px-2 py-2 rounded-lg hover:bg-gray-50">
                  <AlertCircle className={cn('w-4 h-4 flex-shrink-0', a.nivel === 'alto' ? 'text-red-600' : 'text-amber-500')} />
                  <span className="flex-1 text-gray-800">{a.texto}</span>
                  {a.accion && <ChevronRight className="w-4 h-4 text-gray-300" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="lg:col-span-2"><AnamnesisResumen patientId={p.id} alergiasFicha={p.alergias} /></div>

      <button onClick={() => irA('clinica')} className="text-left bg-white rounded-xl border border-gray-200 p-4 hover:border-brand-300">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-gray-900 text-sm">Plan de tratamiento</h3>
          <ChevronRight className="w-4 h-4 text-gray-300" />
        </div>
        {abiertos.length === 0 ? <p className="text-sm text-gray-400">Nada pendiente</p> : (
          <ul className="space-y-1.5">
            {abiertos.slice(0, 6).map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
                <span className="text-gray-800">{i.nombre}</span>
                {piezasDe(i) && <span className="text-xs text-gray-500">{piezasDe(i)}</span>}
                {i.precio != null && <span className="ml-auto text-xs text-gray-500">{money(i.precio)}</span>}
              </li>
            ))}
            {abiertos.length > 6 && <li className="text-xs text-gray-400">y {abiertos.length - 6} más…</li>}
          </ul>
        )}
      </button>

      <button onClick={() => irA('historia')} className="text-left bg-white rounded-xl border border-gray-200 p-4 hover:border-brand-300">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-gray-900 text-sm">Última evolución</h3>
          <ChevronRight className="w-4 h-4 text-gray-300" />
        </div>
        {ultimaEv ? (
          <>
            <p className="text-xs text-gray-500">{formatDateTime(ultimaEv.fecha)}{ultimaEv.authorNombre ? ` · ${ultimaEv.authorNombre}` : ''}</p>
            <p className="text-sm text-gray-800 mt-1 line-clamp-4 whitespace-pre-wrap">{ultimaEv.texto}</p>
          </>
        ) : <p className="text-sm text-gray-400">Sin evoluciones</p>}
      </button>

      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm space-y-1.5">
        <h3 className="font-semibold text-gray-900 text-sm mb-1">Turnos</h3>
        <p className="text-gray-600">Próximo: <b className="text-gray-800">{proximo ? `${formatDateTime(proximo.fechaHora)} · ${proximo.tipoTratamiento || 'Consulta'}` : 'no tiene'}</b></p>
        <p className="text-gray-600">Turnos registrados: {appts.length} · Ausencias: {appts.filter((a) => a.status === 'AUSENTE').length}</p>
        <div className="pt-2">
          <p className="text-xs font-medium text-gray-500 mb-1.5">Dar turno en…</p>
          <DarTurnoRapido patient={p} dentistId={appts[0]?.dentistId ?? null} />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm space-y-1.5">
        <h3 className="font-semibold text-gray-900 text-sm mb-1">Datos útiles</h3>
        {p.motivoPrimeraConsulta && <p className="text-gray-600">Motivo de consulta: <span className="text-gray-800">{p.motivoPrimeraConsulta}</span></p>}
        {p.contactoEmergenciaNombre || p.contactoEmergenciaTel
          ? <p className="text-gray-600">Emergencia: <span className="text-gray-800">{[p.contactoEmergenciaNombre, p.contactoEmergenciaTel].filter(Boolean).join(' · ')}</span></p>
          : null}
        {p.tutorNombre && <p className="text-gray-600">Responsable: <span className="text-gray-800">{p.tutorNombre}{p.tutorRelacion ? ` (${p.tutorRelacion})` : ''}{p.tutorDni ? ` · DNI ${p.tutorDni}` : ''}</span></p>}
        {p.comoNosConocio && <p className="text-gray-600">Nos conoció por: <span className="text-gray-800">{p.comoNosConocio}</span></p>}
        {!p.motivoPrimeraConsulta && !p.contactoEmergenciaTel && !p.tutorNombre && !p.comoNosConocio && <p className="text-gray-400">—</p>}
      </div>
    </div>
  )
}

// ── Administración: datos, presupuestos y pagos, turnos ──────────
function Administracion({ patient: p, appts }: { patient: any; appts: any[] }) {
  const [vista, setVista] = useState<'datos' | 'cuenta' | 'turnos'>('datos')
  const [editing, setEditing] = useState(false)
  const updatePatient = useUpdatePatient(p.id)
  const { label: osLabel } = useObrasSociales()
  const openModal = useUIStore((s) => s.openModal)
  const anios = edad(p.fechaNacimiento)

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
  const dato = (label: string, value?: string | null) => (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-gray-400 font-medium">{label}</span>
      <span className="text-sm text-gray-800 break-words">{value || '—'}</span>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {([['datos', 'Datos personales'], ['cuenta', 'Presupuestos y pagos'], ['turnos', `Turnos (${appts.length})`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setVista(k)}
            className={cn('px-3 py-1.5 rounded-full text-sm whitespace-nowrap border', vista === k ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>
            {l}
          </button>
        ))}
      </div>

      {vista === 'datos' && (editing ? (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <PatientForm defaultValues={p} excludeId={p.id} onSubmit={handleSave} isLoading={updatePatient.isPending}
            submitLabel="Guardar cambios" onCancel={() => setEditing(false)} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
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
              <div className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-2 gap-4">
                {dato('Contacto de emergencia', p.contactoEmergenciaNombre)}
                {dato('Teléfono de emergencia', p.contactoEmergenciaTel)}
                {(p.tutorNombre || (anios != null && anios < 18)) && dato('Adulto responsable', p.tutorNombre ? `${p.tutorNombre}${p.tutorRelacion ? ` (${p.tutorRelacion})` : ''}${p.tutorDni ? ` · DNI ${p.tutorDni}` : ''}` : null)}
                {dato('Motivo de la primera consulta', p.motivoPrimeraConsulta)}
                {dato('Cómo nos conoció', p.comoNosConocio)}
              </div>
              {p.notasMedicas && (
                <div className="bg-white rounded-xl border border-gray-200 p-4">
                  <p className="font-semibold text-gray-700 text-sm mb-1">Notas / descripción del paciente</p>
                  <p className="text-sm text-gray-600 whitespace-pre-wrap">{p.notasMedicas}</p>
                </div>
              )}
              <p className="text-xs text-gray-400">Alta: {formatDateTime(p.createdAt)}</p>
            </div>
          </div>
        </div>
      ))}

      {vista === 'cuenta' && <CuentaTab patientId={p.id} />}

      {vista === 'turnos' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {appts.length === 0 ? (
            <div className="p-8 text-center text-gray-400">Sin turnos registrados</div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {appts.map((a: any) => (
                <li key={a.id}>
                  <button onClick={() => openModal('appointment-detail', { appointmentId: a.id })} className="w-full text-left px-4 py-3 hover:bg-gray-50 flex flex-wrap items-start gap-x-4 gap-y-1">
                    <span className="text-sm font-medium text-gray-800 w-36">{formatDateTime(a.fechaHora)}</span>
                    <span className="text-sm text-gray-600 flex-1 min-w-[160px]">
                      {a.tipoTratamiento || 'Consulta'}{a.dentist?.user ? ` · ${a.dentist.user.nombre} ${a.dentist.user.apellido}` : ''}
                      {(a.canceladoMotivo || a.motivoConsulta) && <span className="block text-xs text-gray-400 line-clamp-2">{a.canceladoMotivo || a.motivoConsulta}</span>}
                    </span>
                    <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium border', (STATUS_COLORS as any)[a.status] ?? 'bg-gray-100 text-gray-600')}>
                      {(STATUS_LABELS as any)[a.status] ?? a.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

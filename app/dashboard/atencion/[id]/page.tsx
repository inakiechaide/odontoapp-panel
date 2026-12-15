'use client'

// Modo atención: todo lo que el odontólogo necesita durante el turno en una sola pantalla.
// Alertas → odontograma y plan (tildar lo hecho hoy) → evolución (plantillas, dictado,
// anestesia, fotos) → cobro → Finalizar. Al finalizar: próximo turno e indicaciones.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Mic, MicOff, Camera, X, Check, Stethoscope, CalendarPlus, FileText, ClipboardList, Loader2, AlertTriangle,
} from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, edad, formatDateTime, money, MEDIOS_PAGO, ATTENDED_STATUSES, FREE_STATUSES } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import { usePatient } from '@/hooks/useData'
import { useObrasSociales } from '@/hooks/useCatalog'
import { usePlan, useRefreshPatient, subirArchivo, comprimirImagen, type PlanItem } from '@/hooks/useClinical'
import { AlertBanner, alertasDe, anamnesisVencida, useAnamnesis } from '@/components/patients/anamnesis'
import { OdontogramaTab } from '@/components/patients/OdontogramaTab'
import { PlanTratamiento, piezasDe } from '@/components/clinical/PlanTratamiento'
import { CAT_EVOLUCION } from '@/components/clinical/HistoriaClinica'
import { DocumentosModal } from '@/components/clinical/Documents'

const ANESTESICOS = ['Lidocaína 2% c/ epinefrina', 'Carticaína 4% c/ epinefrina', 'Mepivacaína 3% s/ vaso', 'Prilocaína 3% c/ felipresina', 'Tópica']
const FRASES = [
  'Se explica el tratamiento y el paciente acepta.',
  'Sin complicaciones.',
  'Se dan indicaciones post-tratamiento.',
  'Control en 7 días.',
  'Paciente refiere dolor a la masticación.',
  'Se realiza profilaxis y enseñanza de técnica de cepillado.',
]

export default function AtencionPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const openModal = useUIStore((s) => s.openModal)

  const { data: appt, isLoading } = useQuery<any>({
    queryKey: ['appointment', id],
    queryFn: async () => (await api.get(`/appointments/${id}`)).data,
    enabled: !!id,
  })
  const patientId: string = appt?.patient?.id ?? ''
  const { data: patient } = usePatient(patientId)
  const { data: anam } = useAnamnesis(patientId)
  const { data: plan } = usePlan(patientId)
  const { label: osLabel } = useObrasSociales()
  const refresh = useRefreshPatient(patientId)

  const [hoy, setHoy] = useState<Set<string>>(new Set())
  const [texto, setTexto] = useState('')
  const [anest, setAnest] = useState({ anestesia: '', carpules: '', lote: '' })
  const [fotos, setFotos] = useState<{ file: Blob; url: string }[]>([])
  const [importe, setImporte] = useState('')
  const [importeTocado, setImporteTocado] = useState(false)
  const [pago, setPago] = useState('')
  const [medio, setMedio] = useState('EFECTIVO')
  const [odoDirty, setOdoDirty] = useState(false)
  const [finalizando, setFinalizando] = useState(false)
  const [fin, setFin] = useState<{ evolutionId: string | null } | null>(null)
  const [docs, setDocs] = useState<string | null>(null)
  const [escuchando, setEscuchando] = useState(false)
  const recRef = useRef<any>(null)
  const fotoRef = useRef<HTMLInputElement>(null)

  // Al abrir, el turno pasa a "En atención"
  useEffect(() => {
    if (!appt || ['EN_CURSO', ...ATTENDED_STATUSES, ...FREE_STATUSES].includes(appt.status)) return
    api.put(`/appointments/${id}/status`, { status: 'EN_CURSO' })
      .then(() => { qc.invalidateQueries({ queryKey: ['agenda'] }); qc.invalidateQueries({ queryKey: ['appointment', id] }) })
      .catch(() => { /* no bloquea la atención */ })
  }, [appt?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  // Aviso si se va sin finalizar
  useEffect(() => {
    if (fin || (!texto && !hoy.size && !fotos.length && !odoDirty)) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [fin, texto, hoy, fotos, odoDirty])

  const hechosHoy = useMemo(() => (plan ?? []).filter((i) => hoy.has(i.id)), [plan, hoy])
  // Lo que se cobra hoy: lo hecho que no está en un presupuesto ya aceptado (ese ya está cargado en la cuenta)
  const sugerido = hechosHoy.filter((i) => !i.enPresupuestoAceptado).reduce((a, i) => a + (i.precio ?? 0), 0)
  useEffect(() => { if (!importeTocado) setImporte(sugerido ? String(sugerido) : '') }, [sugerido, importeTocado])

  const plantillas = useMemo(() => hechosHoy
    .map((i) => ({ nombre: i.nombre, texto: i.treatment?.plantillaEvolucion?.trim() || '' }))
    .filter((p) => p.texto), [hechosHoy])

  function toggleHoy(i: PlanItem) {
    setHoy((s) => {
      const n = new Set(s)
      if (n.has(i.id)) n.delete(i.id)
      else {
        n.add(i.id)
        if (i.requiereConsentimiento && i.consentimiento?.estado !== 'FIRMADO') toast.warning(`${i.nombre}: falta el consentimiento firmado`)
      }
      return n
    })
  }
  const agregarTexto = (t: string) => setTexto((x) => (x.trim() ? `${x.trim()}\n${t}` : t))

  function dictar() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return toast.error('El dictado no está disponible en este navegador (probá con Chrome)')
    if (escuchando) { recRef.current?.stop(); return }
    const rec = new SR()
    rec.lang = 'es-AR'
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = (e: any) => {
      let t = ''
      for (let k = e.resultIndex; k < e.results.length; k++) if (e.results[k].isFinal) t += e.results[k][0].transcript
      t = t.trim()
      if (t) setTexto((x) => (x ? `${x}${/[.\n]$/.test(x) ? ' ' : '. '}${t.charAt(0).toUpperCase()}${t.slice(1)}` : t.charAt(0).toUpperCase() + t.slice(1)))
    }
    rec.onend = () => setEscuchando(false)
    rec.onerror = () => setEscuchando(false)
    recRef.current = rec
    rec.start()
    setEscuchando(true)
  }

  async function onFotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    for (const f of files) {
      const b = await comprimirImagen(f)
      setFotos((x) => [...x, { file: b, url: URL.createObjectURL(b) }])
    }
  }

  async function finalizar() {
    if (odoDirty && !window.confirm('El odontograma tiene cambios sin guardar. ¿Finalizar igual sin guardarlos?')) return
    if (!texto.trim() && !hechosHoy.length) return toast.error('Escribí la evolución o tildá lo que hiciste hoy')
    const sinConsent = hechosHoy.filter((i) => i.requiereConsentimiento && i.consentimiento?.estado !== 'FIRMADO')
    if (sinConsent.length && !window.confirm(`Falta el consentimiento firmado de: ${sinConsent.map((i) => i.nombre).join(', ')}. ¿Finalizar igual?`)) return
    setFinalizando(true)
    try {
      const datos: Record<string, any> = {}
      if (anest.anestesia) datos.anestesia = anest.anestesia
      if (anest.carpules) datos.carpules = Number(anest.carpules) || anest.carpules
      if (anest.lote) datos.lote = anest.lote
      const r = (await api.post(`/appointments/${id}/finalizar`, {
        evolucion: { texto: texto.trim(), datos },
        planHechos: hechosHoy.map((i) => i.id),
        cobro: (Number(importe) > 0 || Number(pago) > 0)
          ? { importe: importe || 0, concepto: hechosHoy.map((i) => `${i.nombre}${piezasDe(i) ? ` ${piezasDe(i)}` : ''}`).join(', ') || appt?.tipoTratamiento || 'Consulta', pagos: Number(pago) > 0 ? [{ monto: pago, medio }] : [] }
          : undefined,
      })).data
      // Fotos: se suben después y quedan vinculadas a la evolución del día
      let fallidas = 0
      for (let k = 0; k < fotos.length; k++) {
        const f = fotos[k]
        try { await subirArchivo(patientId, f.file, CAT_EVOLUCION, r.evolutionId, `atencion-${Date.now()}-${k + 1}.jpg`) } catch { fallidas++ }
      }
      if (fallidas) toast.error(`${fallidas} foto(s) no se pudieron subir. Subilas desde Historia clínica → Imágenes.`)
      toast.success('Atención finalizada')
      refresh()
      ;['agenda', 'appointments', 'dashboard', 'caja'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      qc.invalidateQueries({ queryKey: ['appointment', id] })
      setFin(r)
    } catch (e: any) {
      const m = e?.response?.data?.message
      toast.error(Array.isArray(m) ? m.join(' · ') : m || 'No se pudo finalizar')
    } finally {
      setFinalizando(false)
    }
  }

  const proximoTurno = (dias: number) => {
    const d = new Date(appt.fechaHora)
    d.setDate(d.getDate() + dias)
    openModal('new-appointment', {
      prefillDate: d.toISOString(),
      prefillPatient: {
        id: patient?.id ?? patientId, nombre: appt.patient.nombre, apellido: appt.patient.apellido,
        telefonoWhatsapp: (patient as any)?.telefonoWhatsapp ?? null, obraSocial: (patient as any)?.obraSocial ?? null, alergias: (patient as any)?.alergias ?? [],
      },
    })
  }

  if (user?.role === 'RECEPTIONIST') return <div className="p-8 text-center text-gray-500">El modo atención es para odontólogos.</div>
  if (isLoading || !appt) return <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div>

  const p: any = patient ?? appt.patient
  const anios = edad(p?.fechaNacimiento)
  const alertas = alertasDe(anam?.vigente?.data ?? appt.anamnesis, p?.alergias)
  const v = anam?.vigente
  const yaCerrado = ATTENDED_STATUSES.includes(appt.status) && !fin
  const input = 'w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  if (fin) {
    const indicacionesDe = hechosHoy[0]?.nombre ?? appt.tipoTratamiento
    return (
      <div className="max-w-xl mx-auto space-y-5 py-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto"><Check className="w-8 h-8" /></div>
          <h1 className="text-xl font-bold text-gray-900">Atención de {p.nombre} finalizada</h1>
          <p className="text-sm text-gray-500">Evolución, tratamientos y cobro guardados.</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <p className="font-semibold text-gray-800 flex items-center gap-2"><CalendarPlus className="w-4 h-4" /> Próximo turno</p>
          <div className="grid grid-cols-4 gap-2">
            {[7, 14, 21, 30].map((d) => (
              <button key={d} onClick={() => proximoTurno(d)} className="py-3 border border-gray-300 rounded-xl text-sm font-medium hover:bg-brand-50 hover:border-brand-300">
                {d === 30 ? '1 mes' : `${d / 7} sem.`}
              </button>
            ))}
          </div>
          <button onClick={() => proximoTurno(0)} className="w-full py-2.5 text-sm text-brand-700 hover:bg-brand-50 rounded-xl">Elegir otra fecha…</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setDocs('INDICACIONES')} className="flex items-center justify-center gap-2 py-3.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">
            <ClipboardList className="w-4 h-4" /> Indicaciones
          </button>
          <button onClick={() => setDocs('CERTIFICADO')} className="flex items-center justify-center gap-2 py-3.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">
            <FileText className="w-4 h-4" /> Certificado
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/dashboard/pacientes/${patientId}`} className="py-3 text-center border border-gray-300 rounded-xl text-sm hover:bg-gray-50">Ver ficha</Link>
          <Link href="/dashboard/agenda" className="py-3 text-center bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700">Volver a la agenda</Link>
        </div>
        {docs && <DocumentosModal patient={p} appointmentId={id} tipoInicial={docs} prestacion={indicacionesDe} onClose={() => setDocs(null)} />}
      </div>
    )
  }

  return (
    <div className="max-w-5xl space-y-4">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start gap-3">
        <button onClick={() => router.back()} className="p-2 rounded-lg hover:bg-gray-100 text-gray-400" aria-label="Volver"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-green-700 uppercase tracking-wide flex items-center gap-1"><Stethoscope className="w-3.5 h-3.5" /> En atención</p>
          <h1 className="text-xl font-bold text-gray-900">
            {p.nombre} {p.apellido}{anios != null && <span className="ml-2 text-base font-normal text-gray-500">{anios} años</span>}
          </h1>
          <p className="text-sm text-gray-500">
            {formatDateTime(appt.fechaHora)} · {appt.tipoTratamiento || 'Consulta'} · {osLabel(p.obraSocial)}
            {appt.nroAutorizacion ? ` · Aut. ${appt.nroAutorizacion}` : ''}
          </p>
          {appt.motivoConsulta && <p className="text-sm text-gray-600 mt-0.5">Motivo: {appt.motivoConsulta}</p>}
        </div>
        <Link href={`/dashboard/pacientes/${patientId}`} className="px-2.5 sm:px-3 py-1.5 sm:py-2 border border-gray-300 rounded-xl text-xs sm:text-sm hover:bg-gray-50 whitespace-nowrap">Ficha</Link>
      </div>

      {yaCerrado && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900">
          Este turno ya figura como atendido. Lo que agregues ahora se suma a la historia clínica.
        </div>
      )}
      <AlertBanner alertas={alertas} />
      {p.notasMedicas && (
        <details className="bg-amber-50/60 rounded-xl border border-amber-200 p-3" open>
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">Notas del paciente</summary>
          <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed mt-1.5">{p.notasMedicas}</p>
        </details>
      )}
      {(!v || (v.origen === 'PACIENTE' && v.revisada === false) || anamnesisVencida(v)) && (
        <Link href={`/dashboard/pacientes/${patientId}?tab=anamnesis`} className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {!v ? 'Falta la anamnesis: completala antes de empezar.' : v.revisada === false ? 'El paciente completó la anamnesis: revisala con él.' : 'La anamnesis tiene más de un año: preguntá si hubo cambios.'}
        </Link>
      )}

      {/* 1. Odontograma y plan */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide">1 · Odontograma y plan</h2>
        <details className="bg-white rounded-xl border border-gray-200 p-3 group" open={!(plan ?? []).some((i) => i.abierto)}>
          <summary className="cursor-pointer text-sm font-medium text-gray-700">Odontograma <span className="text-gray-400 font-normal">(marcá en azul lo que hay que hacer y guardá)</span></summary>
          <div className="mt-3"><OdontogramaTab patientId={patientId} onDirtyChange={setOdoDirty} /></div>
        </details>
        {patient && <PlanTratamiento patient={patient} modo="atencion" hoy={hoy} onToggleHoy={toggleHoy} />}
      </section>

      {/* 2. Evolución */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide">2 · Evolución</h2>
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          {(plantillas.length > 0 || FRASES.length > 0) && (
            <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 sm:flex-wrap sm:overflow-visible">
              {plantillas.map((pl) => (
                <button key={pl.nombre} onClick={() => agregarTexto(pl.texto)} className="flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium bg-brand-50 text-brand-800 border border-brand-200 hover:bg-brand-100">
                  + Plantilla {pl.nombre}
                </button>
              ))}
              {FRASES.map((f) => (
                <button key={f} onClick={() => agregarTexto(f)} className="flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs bg-gray-100 text-gray-700 hover:bg-gray-200">{f}</button>
              ))}
            </div>
          )}
          <div className="relative">
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className={cn(input, 'pr-14 leading-relaxed')}
              placeholder={hechosHoy.length ? `Se agrega solo: "Realizado: ${hechosHoy.map((i) => i.nombre).join('; ')}". Sumá hallazgos e indicaciones…` : 'Qué se hizo, hallazgos, indicaciones…'} />
            <button onClick={dictar} aria-label={escuchando ? 'Detener dictado' : 'Dictar'} title="Dictar por voz"
              className={cn('absolute right-2 top-2 w-10 h-10 rounded-full flex items-center justify-center', escuchando ? 'bg-red-600 text-white animate-pulse' : 'bg-gray-100 text-gray-600 hover:bg-gray-200')}>
              {escuchando ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_140px] gap-2">
            <select value={anest.anestesia} onChange={(e) => setAnest((a) => ({ ...a, anestesia: e.target.value }))} className={input} aria-label="Anestesia">
              <option value="">Sin anestesia</option>
              {ANESTESICOS.map((a) => <option key={a}>{a}</option>)}
            </select>
            {anest.anestesia && <>
              <input value={anest.carpules} onChange={(e) => setAnest((a) => ({ ...a, carpules: e.target.value }))} className={input} placeholder="Carpules" inputMode="decimal" />
              <input value={anest.lote} onChange={(e) => setAnest((a) => ({ ...a, lote: e.target.value }))} className={input} placeholder="Lote" />
            </>}
          </div>
          <div>
            <input ref={fotoRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onFotos} />
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button onClick={() => fotoRef.current?.click()} className="flex-shrink-0 w-20 h-20 rounded-xl border-2 border-dashed border-gray-300 text-gray-500 flex flex-col items-center justify-center text-xs gap-1 hover:border-brand-400">
                <Camera className="w-5 h-5" /> Foto
              </button>
              {fotos.map((f, k) => (
                <div key={f.url} className="relative flex-shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={`Foto ${k + 1}`} className="w-20 h-20 object-cover rounded-xl border border-gray-200" />
                  <button onClick={() => setFotos((x) => x.filter((_, j) => j !== k))} aria-label="Quitar foto" className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Cobro */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide">3 · Cobro</h2>
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          {hechosHoy.some((i) => i.enPresupuestoAceptado) && (
            <p className="text-xs text-gray-500">Lo que está en un presupuesto aceptado ya figura en la cuenta: no se vuelve a cargar.</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-gray-500">Importe de hoy
              <input value={importe} onChange={(e) => { setImporte(e.target.value); setImporteTocado(true) }} className={cn(input, 'mt-1')} inputMode="decimal" placeholder="0" />
            </label>
            <label className="text-xs text-gray-500">Paga ahora
              <div className="flex gap-1 mt-1">
                <input value={pago} onChange={(e) => setPago(e.target.value)} className={input} inputMode="decimal" placeholder="0" />
                {Number(importe) > 0 && <button onClick={() => setPago(importe)} className="px-2 text-xs border border-gray-300 rounded-xl hover:bg-gray-50 whitespace-nowrap">Todo</button>}
              </div>
            </label>
            <label className="text-xs text-gray-500">Medio
              <select value={medio} onChange={(e) => setMedio(e.target.value)} className={cn(input, 'mt-1')}>
                {Object.entries(MEDIOS_PAGO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
          </div>
          {(Number(importe) > 0 || Number(pago) > 0) && (
            <p className="text-sm text-gray-600">Queda {Number(importe) - Number(pago) > 0 ? <b className="text-red-700">debiendo {money(Number(importe) - Number(pago))}</b> : 'al día'} por hoy.</p>
          )}
        </div>
      </section>

      {/* Barra fija */}
      <div className="sticky bottom-0 z-30 -mx-4 sm:mx-0 bg-white/95 backdrop-blur border-t sm:border sm:rounded-2xl border-gray-200 px-4 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <p className="hidden sm:block flex-1 text-sm text-gray-600 truncate">
            {hechosHoy.length ? `Hoy: ${hechosHoy.map((i) => `${i.nombre}${i.dientesAfectados?.length ? ` ${i.dientesAfectados.join(',')}` : ''}`).join(' · ')}` : 'Tildá en el plan lo que hiciste hoy'}
          </p>
          <button onClick={finalizar} disabled={finalizando}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-8 py-3.5 bg-green-600 text-white text-base font-semibold rounded-xl hover:bg-green-700 disabled:opacity-60">
            {finalizando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />} Finalizar atención
          </button>
        </div>
      </div>
    </div>
  )
}

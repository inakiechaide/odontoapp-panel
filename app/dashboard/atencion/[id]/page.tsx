'use client'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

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
import { usePlan, useEvolutions, useRefreshPatient, subirArchivo, comprimirImagen, type PlanItem } from '@/hooks/useClinical'
import { AnamnesisResumen, alertasDe, anamnesisVencida, useAnamnesis } from '@/components/patients/anamnesis'
import { OdontogramaTab } from '@/components/patients/OdontogramaTab'
import { PlanTratamiento, piezasDe } from '@/components/clinical/PlanTratamiento'
import { CAT_EVOLUCION } from '@/components/clinical/HistoriaClinica'
import { DocumentosModal } from '@/components/clinical/Documents'
import { DarTurnoRapido } from '@/components/agenda/TurnoRapido'
import { ArchivosPaciente } from '@/components/clinical/ArchivosPaciente'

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

  const { data: appt, isLoading } = useQuery<any>({
    queryKey: ['appointment', id],
    queryFn: async () => (await api.get(`/appointments/${id}`)).data,
    enabled: !!id,
  })
  const patientId: string = appt?.patient?.id ?? ''
  const { data: patient } = usePatient(patientId)
  const { data: anam } = useAnamnesis(patientId)
  const { data: plan } = usePlan(patientId)
  const { data: evs } = useEvolutions(patientId)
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
  const [borradorListo, setBorradorListo] = useState(false)
  const [guardadoEn, setGuardadoEn] = useState<Date | null>(null)
  const claveBorrador = `odontoapp_atencion_${id}`

  // Borrador: lo que se escribe se guarda en el dispositivo y se recupera si se cierra la pestaña
  useEffect(() => {
    try {
      const raw = localStorage.getItem(claveBorrador)
      if (raw) {
        const b = JSON.parse(raw)
        if (b && (b.texto || b.hoy?.length || b.anest?.anestesia || b.importe || b.pago)) {
          setTexto(b.texto ?? '')
          setHoy(new Set(b.hoy ?? []))
          if (b.anest) setAnest(b.anest)
          if (b.importe) { setImporte(b.importe); setImporteTocado(true) }
          if (b.pago) setPago(b.pago)
          if (b.medio) setMedio(b.medio)
          toast.info('Recuperamos lo que habías cargado en esta atención', {
            action: { label: 'Descartar', onClick: () => { localStorage.removeItem(claveBorrador); setTexto(''); setHoy(new Set()); setAnest({ anestesia: '', carpules: '', lote: '' }); setImporte(''); setImporteTocado(false); setPago('') } },
          })
        }
      }
    } catch { /* sin almacenamiento */ }
    setBorradorListo(true)
  }, [claveBorrador])
  useEffect(() => {
    if (!borradorListo || fin) return
    const t = setTimeout(() => {
      try {
        const b = { texto, hoy: Array.from(hoy), anest, importe: importeTocado ? importe : '', pago, medio, ts: Date.now() }
        if (texto || hoy.size || anest.anestesia || b.importe || pago) { localStorage.setItem(claveBorrador, JSON.stringify(b)); setGuardadoEn(new Date()) }
        else localStorage.removeItem(claveBorrador)
      } catch { /* sin almacenamiento */ }
    }, 600)
    return () => clearTimeout(t)
  }, [borradorListo, fin, texto, hoy, anest, importe, importeTocado, pago, medio, claveBorrador])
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
    if (odoDirty && !(await confirmar({ titulo: 'El odontograma tiene cambios sin guardar', mensaje: 'Si finalizás ahora, esos cambios se pierden. Guardalo antes si querés conservarlos.', aceptar: 'Finalizar igual', cancelar: 'Volver', peligro: true }))) return
    if (!texto.trim() && !hechosHoy.length) return toast.error('Escribí la evolución o tildá lo que hiciste hoy')
    const sinConsent = hechosHoy.filter((i) => i.requiereConsentimiento && i.consentimiento?.estado !== 'FIRMADO')
    if (sinConsent.length && !(await confirmar({ titulo: 'Falta consentimiento firmado', mensaje: `No está firmado el consentimiento de: ${sinConsent.map((i) => i.nombre).join(', ')}.`, aceptar: 'Finalizar igual', cancelar: 'Volver', peligro: true }))) return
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
      try { localStorage.removeItem(claveBorrador) } catch { /* */ }
      setFin(r)
    } catch (e: any) {
      const m = e?.response?.data?.message
      toast.error(Array.isArray(m) ? m.join(' · ') : m || 'No se pudo finalizar')
    } finally {
      setFinalizando(false)
    }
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
          <DarTurnoRapido patient={p} dentistId={appt.dentistId} grande />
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

  const saldo = Number(p?.resumen?.saldo ?? 0)
  const abiertos = (plan ?? []).filter((x) => x.abierto)
  const sinConsent = abiertos.filter((x) => x.requiereConsentimiento && x.consentimiento?.estado !== 'FIRMADO')
  const ultimas = (evs ?? []).filter((e) => !e.anulada && !e.parentId).slice(0, 3)
  const avisos: { txt: string; href?: string; tono: 'rojo' | 'ambar' }[] = []
  if (!v) avisos.push({ txt: 'Sin anamnesis', href: `/dashboard/pacientes/${patientId}?tab=anamnesis`, tono: 'rojo' })
  else if (v.origen === 'PACIENTE' && v.revisada === false) avisos.push({ txt: 'Anamnesis sin revisar', href: `/dashboard/pacientes/${patientId}?tab=anamnesis`, tono: 'ambar' })
  else if (anamnesisVencida(v)) avisos.push({ txt: 'Anamnesis de hace más de 1 año', href: `/dashboard/pacientes/${patientId}?tab=anamnesis`, tono: 'ambar' })
  sinConsent.forEach((x) => avisos.push({ txt: `Falta consentimiento: ${x.nombre}${x.dientesAfectados?.length ? ` ${x.dientesAfectados.join(',')}` : ''}`, tono: 'rojo' }))
  if (saldo > 0) avisos.push({ txt: `Debe ${money(saldo)}`, tono: 'ambar' })
  if (anios != null && anios < 18 && !p.tutorNombre) avisos.push({ txt: 'Menor sin adulto responsable cargado', href: `/dashboard/pacientes/${patientId}?tab=admin`, tono: 'rojo' })

  const finalizarBtn = (cls?: string) => (
    <button onClick={finalizar} disabled={finalizando}
      className={cn('flex items-center justify-center gap-2 px-6 py-3.5 bg-green-600 text-white text-base font-semibold rounded-xl hover:bg-green-700 disabled:opacity-60', cls)}>
      {finalizando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />} Finalizar atención
    </button>
  )

  return (
    <div className="max-w-7xl space-y-4">
      {/* ── Cabecera: quién es y qué no puede pasarse por alto ── */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <button onClick={() => router.back()} className="p-1.5 -ml-1 rounded-lg hover:bg-gray-100 text-gray-400" aria-label="Volver"><ArrowLeft className="w-5 h-5" /></button>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{p.nombre} {p.apellido}</h1>
              <span className="text-gray-500">{anios != null ? `${anios} años · ` : ''}{osLabel(p.obraSocial)}{appt.nroAutorizacion ? ` · Aut. ${appt.nroAutorizacion}` : ''}</span>
            </div>
            <p className="text-sm text-gray-600 mt-0.5">
              <span className="inline-flex items-center gap-1 text-green-700 font-semibold mr-1.5"><Stethoscope className="w-3.5 h-3.5" /> En atención</span>
              {formatDateTime(appt.fechaHora).split(' ').pop()} · <b className="font-medium text-gray-800">{appt.tipoTratamiento || 'Consulta'}</b>
              {appt.motivoConsulta && <> · Motivo: <b className="font-medium text-gray-800">{appt.motivoConsulta}</b></>}
            </p>
          </div>
          <Link href={`/dashboard/pacientes/${patientId}`} className="px-3 py-1.5 border border-gray-300 rounded-xl text-sm hover:bg-gray-50 whitespace-nowrap">Ficha</Link>
        </div>

        {alertas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            {alertas.map((a) => <span key={a} className="px-2 py-0.5 rounded-full bg-red-600 text-white text-xs font-semibold">{a}</span>)}
          </div>
        )}
        {avisos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {avisos.map((a) => {
              const cls = cn('px-2.5 py-1 rounded-full text-xs font-medium border', a.tono === 'rojo' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-900')
              return a.href ? <Link key={a.txt} href={a.href} className={cn(cls, 'hover:underline')}>{a.txt}</Link> : <span key={a.txt} className={cls}>{a.txt}</span>
            })}
          </div>
        )}
        {p.notasMedicas && (
          <details className="rounded-xl bg-amber-50/60 border border-amber-200 px-3 py-2 group">
            <summary className="cursor-pointer text-sm text-gray-800 list-none">
              <b>Notas:</b> <span className="group-open:hidden">{p.notasMedicas.length > 140 ? `${p.notasMedicas.slice(0, 140)}… ` : p.notasMedicas}</span>
              {p.notasMedicas.length > 140 && <span className="text-brand-700 text-xs group-open:hidden"> ver todo</span>}
            </summary>
            <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{p.notasMedicas}</p>
          </details>
        )}
        {yaCerrado && <p className="text-xs text-blue-800 bg-blue-50 rounded-lg px-3 py-1.5">Este turno ya figura como atendido: lo que agregues se suma a la historia clínica.</p>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-4 items-start">
        {/* ── Izquierda: boca y plan ── */}
        <div className="space-y-4 min-w-0">
          <AnamnesisResumen patientId={patientId} alergiasFicha={p?.alergias} compacto />
          {patient && <PlanTratamiento patient={patient} modo="atencion" hoy={hoy} onToggleHoy={toggleHoy} />}
          <ArchivosPaciente patientId={patientId} />
          {ultimas.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-900 mb-2">Últimas evoluciones</p>
              <ul className="space-y-2.5">
                {ultimas.map((e) => (
                  <li key={e.id} className="text-sm">
                    <p className="text-xs text-gray-500">{formatDateTime(e.fecha)}{e.authorNombre ? ` · ${e.authorNombre}` : ''}</p>
                    <p className="text-gray-800 whitespace-pre-wrap line-clamp-3">{e.texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* ── Derecha: lo de hoy (queda a la vista) ── */}
        <div className="lg:sticky lg:top-4 space-y-3">
          <div className="bg-white rounded-2xl border-2 border-green-200 p-4 space-y-4">
            <div>
              <p className="text-sm font-bold text-gray-900">Hoy</p>
              {hechosHoy.length ? (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {hechosHoy.map((x) => (
                    <button key={x.id} onClick={() => toggleHoy(x)} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-600 text-white text-xs font-medium">
                      <Check className="w-3.5 h-3.5" /> {x.nombre}{piezasDe(x) ? ` ${piezasDe(x)}` : ''} <X className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              ) : <p className="text-xs text-gray-500 mt-1">Tocá ✓ en el plan en lo que hagas hoy (o escribí la evolución).</p>}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-800">Evolución {guardadoEn && <span className="ml-1 text-[11px] font-normal text-gray-400">· borrador guardado {guardadoEn.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span>}</p>
                <button onClick={dictar} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium', escuchando ? 'bg-red-600 text-white animate-pulse' : 'bg-gray-100 text-gray-700 hover:bg-gray-200')}>
                  {escuchando ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />} {escuchando ? 'Detener' : 'Dictar'}
                </button>
              </div>
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} className={cn(input, 'leading-relaxed')}
                placeholder={hechosHoy.length ? 'Lo tildado se agrega solo. Sumá hallazgos e indicaciones…' : 'Qué se hizo, hallazgos, indicaciones…'} />
              <div className="flex flex-wrap gap-1.5">
                {plantillas.map((pl) => (
                  <button key={pl.nombre} onClick={() => agregarTexto(pl.texto)} className="flex-shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-medium bg-brand-50 text-brand-800 border border-brand-200">+ {pl.nombre}</button>
                ))}
                {FRASES.map((f) => (
                  <button key={f} onClick={() => agregarTexto(f)} className="flex-shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-xs bg-gray-100 text-gray-700 hover:bg-gray-200">{f}</button>
                ))}
              </div>
              <div className="grid grid-cols-[1fr_72px_88px] gap-1.5">
                <select value={anest.anestesia} onChange={(e) => setAnest((a) => ({ ...a, anestesia: e.target.value }))} className={cn(input, 'py-2 text-sm')} aria-label="Anestesia">
                  <option value="">Sin anestesia</option>
                  {ANESTESICOS.map((a) => <option key={a}>{a}</option>)}
                </select>
                <input value={anest.carpules} onChange={(e) => setAnest((a) => ({ ...a, carpules: e.target.value }))} disabled={!anest.anestesia} className={cn(input, 'py-2 text-sm disabled:bg-gray-50')} placeholder="Carp." inputMode="decimal" />
                <input value={anest.lote} onChange={(e) => setAnest((a) => ({ ...a, lote: e.target.value }))} disabled={!anest.anestesia} className={cn(input, 'py-2 text-sm disabled:bg-gray-50')} placeholder="Lote" />
              </div>
              <input ref={fotoRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onFotos} />
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button onClick={() => fotoRef.current?.click()} className="flex-shrink-0 w-16 h-16 rounded-xl border-2 border-dashed border-gray-300 text-gray-500 flex flex-col items-center justify-center text-[11px] gap-0.5 hover:border-brand-400">
                  <Camera className="w-5 h-5" /> Foto
                </button>
                {fotos.map((f, k) => (
                  <div key={f.url} className="relative flex-shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.url} alt={`Foto ${k + 1}`} className="w-16 h-16 object-cover rounded-xl border border-gray-200" />
                    <button onClick={() => setFotos((x) => x.filter((_, j) => j !== k))} aria-label="Quitar foto" className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gray-900 text-white flex items-center justify-center"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-gray-100 pt-3">
              <p className="text-sm font-semibold text-gray-800">Cobro de hoy</p>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="text-[11px] text-gray-500">Importe
                  <input value={importe} onChange={(e) => { setImporte(e.target.value); setImporteTocado(true) }} className={cn(input, 'py-2 mt-0.5')} inputMode="decimal" placeholder="0" />
                </label>
                <label className="text-[11px] text-gray-500">Paga ahora
                  <div className="flex gap-1 mt-0.5">
                    <input value={pago} onChange={(e) => setPago(e.target.value)} className={cn(input, 'py-2')} inputMode="decimal" placeholder="0" />
                    {Number(importe) > 0 && <button onClick={() => setPago(importe)} className="px-2 text-xs border border-gray-300 rounded-xl hover:bg-gray-50">Todo</button>}
                  </div>
                </label>
              </div>
              {Number(pago) > 0 && (
                <div className="flex gap-1 flex-wrap">
                  {Object.entries(MEDIOS_PAGO).map(([k, l]) => (
                    <button key={k} onClick={() => setMedio(k)} className={cn('px-2.5 py-1 rounded-full text-xs border', medio === k ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600')}>{l}</button>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-500">
                {hechosHoy.some((x) => x.enPresupuestoAceptado) ? 'Lo que está en un presupuesto aceptado ya está en la cuenta. ' : ''}
                {(Number(importe) > 0 || Number(pago) > 0) && (Number(importe) - Number(pago) > 0 ? <b className="text-red-700">Queda debiendo {money(Number(importe) - Number(pago))}</b> : 'Queda al día por hoy.')}
                {saldo > 0 && <> Saldo anterior: <b className="text-red-700">{money(saldo)}</b></>}
              </p>
            </div>

            {finalizarBtn('w-full hidden lg:flex')}
          </div>
        </div>
      </div>

      {/* Odontograma a todo el ancho */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3 sm:p-4">
        <p className="text-sm font-semibold text-gray-900 mb-2">Odontograma <span className="font-normal text-gray-400">· azul = a realizar (pasa al plan al guardar)</span></p>
        <OdontogramaTab patientId={patientId} onDirtyChange={setOdoDirty} compacto />
      </div>

      {/* Barra fija en celular/tablet */}
      <div className="lg:hidden sticky bottom-0 z-30 -mx-4 sm:mx-0 bg-white/95 backdrop-blur border-t sm:border sm:rounded-2xl border-gray-200 px-4 py-3 shadow-lg flex items-center gap-3">
        <p className="flex-1 text-xs text-gray-600 truncate">{hechosHoy.length ? `Hoy: ${hechosHoy.map((x) => x.nombre).join(' · ')}` : 'Tildá lo que hiciste hoy'}</p>
        {finalizarBtn()}
      </div>
    </div>
  )
}

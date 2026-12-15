'use client'

// Consentimiento con firma (en pantalla o por enlace de WhatsApp) y documentos rápidos
// (indicaciones post-tratamiento, certificado de asistencia, derivación)
import { useEffect, useRef, useState } from 'react'
import { X, PenLine, Send, Printer, MessageCircle, Copy } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { abrirWhatsApp, cn, imprimirTexto, waLink } from '@/lib/utils'
import { useClinic } from '@/hooks/useCatalog'
import { useTemplates, useRefreshPatient } from '@/hooks/useClinical'
import { SignaturePad, type SignaturePadHandle } from './SignaturePad'

interface PatientLite { id: string; nombre: string; apellido: string; dni?: string | null; telefonoWhatsapp?: string | null; tutorNombre?: string | null; tutorDni?: string | null; tutorRelacion?: string | null }

const errMsg = (e: any, def: string) => {
  const m = e?.response?.data?.message
  return Array.isArray(m) ? m.join(' · ') : m || def
}

function Shell({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/40" onClick={onClose}>
      <div className={cn('bg-white w-full sm:rounded-2xl rounded-t-2xl shadow-xl max-h-[94vh] flex flex-col', wide ? 'sm:max-w-3xl' : 'sm:max-w-xl')}
        onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Cerrar"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4">{children}</div>
      </div>
    </div>
  )
}

// ── Consentimiento informado ──────────────────────────────────────
export function ConsentModal({ patient, planItemId, appointmentId, prestacion, treatmentId, onClose }: {
  patient: PatientLite; planItemId?: string | null; appointmentId?: string | null
  prestacion?: string | null; treatmentId?: string | null; onClose: () => void
}) {
  const { data: plantillas } = useTemplates('CONSENTIMIENTO')
  const refresh = useRefreshPatient(patient.id)
  const [templateId, setTemplateId] = useState('')
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [paso, setPaso] = useState<'texto' | 'firma'>('texto')
  const [cargando, setCargando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const menor = !!patient.tutorNombre
  const [firmante, setFirmante] = useState({
    nombre: menor ? patient.tutorNombre ?? '' : `${patient.nombre} ${patient.apellido}`,
    dni: menor ? patient.tutorDni ?? '' : patient.dni ?? '',
    relacion: menor ? patient.tutorRelacion || 'Tutor/a' : 'Paciente',
  })
  const [acepto, setAcepto] = useState(false)
  const [conFirma, setConFirma] = useState(false)
  const pad = useRef<SignaturePadHandle>(null)

  // Plantilla sugerida: la del tratamiento (si la tiene) o la primera
  useEffect(() => {
    if (!plantillas?.length || templateId) return
    const p = (prestacion ?? '').toLowerCase()
    const claves: [RegExp, string][] = [[/extrac|exodon/, 'extrac'], [/conducto|endodon/, 'conducto'], [/implante/, 'implante'], [/blanque/, 'blanque']]
    const clave = claves.find(([re]) => re.test(p))?.[1]
    const sugerida =
      plantillas.find((t) => treatmentId && t.treatmentId === treatmentId) ??
      (clave ? plantillas.find((t) => t.nombre.toLowerCase().includes(clave)) : undefined) ??
      plantillas.find((t) => /general/i.test(t.nombre)) ?? plantillas[0]
    setTemplateId(sugerida.id)
  }, [plantillas, templateId, prestacion, treatmentId])

  useEffect(() => {
    if (!templateId) return
    setCargando(true)
    api.post(`/patients/${patient.id}/documents/render`, { templateId, planItemId, appointmentId })
      .then(({ data }) => { setTexto(data.texto); setTitulo(data.titulo) })
      .catch((e) => toast.error(errMsg(e, 'No se pudo cargar la plantilla')))
      .finally(() => setCargando(false))
  }, [templateId, patient.id, planItemId, appointmentId])

  const crear = async () => (await api.post(`/patients/${patient.id}/consents`, { templateId, planItemId, appointmentId, titulo, texto })).data

  async function firmarAhora() {
    const png = pad.current?.toDataURL()
    if (!png) return toast.error('Falta la firma')
    if (!acepto) return toast.error('Falta confirmar que leyó y acepta')
    setGuardando(true)
    try {
      const c = await crear()
      await api.post(`/consents/${c.id}/sign`, {
        firmaPng: png, firmanteNombre: firmante.nombre, firmanteDni: firmante.dni, firmanteRelacion: firmante.relacion, acepto: true,
      })
      toast.success('Consentimiento firmado. El PDF quedó guardado en la historia clínica.')
      refresh('patient-consents', 'patient-plan', 'attachments')
      onClose()
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo firmar'))
    } finally {
      setGuardando(false)
    }
  }

  async function enviarEnlace() {
    setGuardando(true)
    try {
      await abrirWhatsApp(async () => {
        const c = await crear()
        const url = `${window.location.origin}/firmar/${c.token}`
        const wa = waLink(patient.telefonoWhatsapp, `Hola ${patient.nombre}! Te mando el consentimiento para "${c.titulo}". Leelo con tranquilidad y firmalo desde acá: ${url}`)
        if (!wa) { await navigator.clipboard?.writeText(url).catch(() => {}); toast.success('Enlace copiado: el paciente no tiene WhatsApp cargado') }
        return wa
      })
      toast.success('Enlace generado. Vence en 7 días.')
      refresh('patient-consents', 'patient-plan')
      onClose()
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo generar el enlace'))
    } finally {
      setGuardando(false)
    }
  }

  const input = 'w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <Shell title="Consentimiento informado" onClose={onClose} wide>
      {paso === 'texto' ? (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Plantilla</label>
            <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={input}>
              {(plantillas ?? []).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            {!plantillas?.length && <p className="text-xs text-gray-500 mt-1">No hay plantillas. Cargalas en Configuración → Documentos.</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Texto (podés ajustarlo antes de firmar)</label>
            <textarea value={cargando ? 'Cargando…' : texto} onChange={(e) => setTexto(e.target.value)} rows={12} className={cn(input, 'font-[inherit] leading-relaxed')} />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
            <button onClick={enviarEnlace} disabled={guardando || cargando || texto.length < 20}
              className="flex items-center justify-center gap-2 px-4 py-3 border border-green-300 text-green-800 rounded-xl text-sm font-medium hover:bg-green-50 disabled:opacity-50">
              <Send className="w-4 h-4" /> Enviar para firmar por WhatsApp
            </button>
            <button onClick={() => setPaso('firma')} disabled={cargando || texto.length < 20}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
              <PenLine className="w-4 h-4" /> Firmar ahora en pantalla
            </button>
          </div>
        </>
      ) : (
        <>
          <details className="rounded-lg border border-gray-200 p-3 text-sm">
            <summary className="cursor-pointer font-medium text-gray-700">{titulo} (ver texto)</summary>
            <p className="whitespace-pre-wrap text-gray-600 mt-2">{texto}</p>
          </details>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1">Firma</label>
              <select value={firmante.relacion} onChange={(e) => setFirmante((f) => ({ ...f, relacion: e.target.value }))} className={input}>
                {['Paciente', 'Madre', 'Padre', 'Tutor/a', 'Representante'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre y apellido</label>
              <input value={firmante.nombre} onChange={(e) => setFirmante((f) => ({ ...f, nombre: e.target.value }))} className={input} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">DNI</label>
              <input value={firmante.dni} onChange={(e) => setFirmante((f) => ({ ...f, dni: e.target.value }))} inputMode="numeric" className={input} />
            </div>
          </div>
          <SignaturePad ref={pad} height={220} onChange={(empty) => setConFirma(!empty)} />
          <label className="flex items-start gap-2.5 text-sm text-gray-700">
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-0.5 w-4 h-4 rounded" />
            Leí el texto, me explicaron el tratamiento y doy mi consentimiento.
          </label>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-between">
            <button onClick={() => setPaso('texto')} className="px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-100 rounded-xl">← Volver al texto</button>
            <button onClick={firmarAhora} disabled={guardando || !acepto || !conFirma}
              className="px-5 py-3 bg-brand-600 text-white rounded-xl text-sm font-semibold hover:bg-brand-700 disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Guardar firma'}
            </button>
          </div>
          <p className="text-xs text-gray-400">Se genera un PDF que no se puede modificar, con la fecha, la firma y una huella digital del texto.</p>
        </>
      )}
    </Shell>
  )
}

// ── Documentos rápidos ────────────────────────────────────────────
const TIPOS_DOC = [
  { id: 'INDICACIONES', label: 'Indicaciones' },
  { id: 'CERTIFICADO', label: 'Certificado de asistencia' },
  { id: 'DERIVACION', label: 'Derivación' },
]

export function DocumentosModal({ patient, appointmentId, planItemId, tipoInicial, prestacion, onClose }: {
  patient: PatientLite; appointmentId?: string | null; planItemId?: string | null; tipoInicial?: string; prestacion?: string | null; onClose: () => void
}) {
  const [tipo, setTipo] = useState(tipoInicial ?? 'INDICACIONES')
  const { data: plantillas } = useTemplates(tipo)
  const { data: clinic } = useClinic()
  const [templateId, setTemplateId] = useState('')
  const [texto, setTexto] = useState('')
  const [titulo, setTitulo] = useState('')

  useEffect(() => { setTemplateId(''); setTexto('') }, [tipo])
  useEffect(() => {
    if (!plantillas?.length || templateId) return
    const p = (prestacion ?? '').toLowerCase()
    const clave = [[/extrac|exodon/, 'extrac'], [/conducto|endodon/, 'conducto'], [/blanque/, 'blanque']].find(([re]) => (re as RegExp).test(p))?.[1] as string | undefined
    setTemplateId((clave && plantillas.find((t) => t.nombre.toLowerCase().includes(clave))?.id) || plantillas[0].id)
  }, [plantillas, templateId, prestacion])
  useEffect(() => {
    if (!templateId) return
    api.post(`/patients/${patient.id}/documents/render`, { templateId, appointmentId, planItemId })
      .then(({ data }) => { setTexto(data.texto); setTitulo(data.titulo) })
      .catch((e) => toast.error(errMsg(e, 'No se pudo cargar la plantilla')))
  }, [templateId, patient.id, appointmentId, planItemId])

  const wa = waLink(patient.telefonoWhatsapp, texto)
  const input = 'w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <Shell title="Documentos" onClose={onClose} wide>
      <div className="flex gap-1.5 flex-wrap">
        {TIPOS_DOC.map((t) => (
          <button key={t.id} onClick={() => setTipo(t.id)}
            className={cn('px-3 py-2 rounded-lg text-sm border', tipo === t.id ? 'bg-brand-600 text-white border-brand-600' : 'border-gray-300 text-gray-700 hover:bg-gray-50')}>
            {t.label}
          </button>
        ))}
      </div>
      <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={input} aria-label="Plantilla">
        {(plantillas ?? []).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
      </select>
      {!plantillas?.length && <p className="text-xs text-gray-500">No hay plantillas de este tipo. Cargalas en Configuración → Documentos.</p>}
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={12} className={cn(input, 'leading-relaxed')} />
      <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
        <button onClick={() => { navigator.clipboard?.writeText(texto); toast.success('Copiado') }} disabled={!texto}
          className="flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-300 rounded-xl text-sm hover:bg-gray-50 disabled:opacity-50">
          <Copy className="w-4 h-4" /> Copiar
        </button>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-2.5 border border-green-300 text-green-800 rounded-xl text-sm hover:bg-green-50">
            <MessageCircle className="w-4 h-4" /> Mandar por WhatsApp
          </a>
        )}
        <button onClick={() => imprimirTexto(titulo, texto, clinic ?? undefined)} disabled={!texto}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
          <Printer className="w-4 h-4" /> Imprimir
        </button>
      </div>
    </Shell>
  )
}

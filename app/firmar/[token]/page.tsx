'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { publicApi } from '@/lib/public-api'
import { SignaturePad, type SignaturePadHandle } from '@/components/clinical/SignaturePad'

interface Info { titulo: string; texto: string | null; estado: string; vencido: boolean; firmadoAt: string | null; paciente: string; consultorio: string; profesional: string }

export default function FirmarPage() {
  const { token } = useParams<{ token: string }>()
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState('')
  const [firmante, setFirmante] = useState({ nombre: '', dni: '', relacion: 'Paciente' })
  const [acepto, setAcepto] = useState(false)
  const [conFirma, setConFirma] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)
  const pad = useRef<SignaturePadHandle>(null)

  useEffect(() => {
    publicApi<Info>(`/consents/${token}`)
      .then((d) => { setInfo(d); setFirmante((f) => ({ ...f, nombre: d.paciente })) })
      .catch((e) => setError(e.message))
  }, [token])

  async function firmar() {
    const png = pad.current?.toDataURL()
    if (!png) return setError('Falta la firma')
    setEnviando(true); setError('')
    try {
      await publicApi(`/consents/${token}/sign`, { firmaPng: png, firmanteNombre: firmante.nombre, firmanteDni: firmante.dni, firmanteRelacion: firmante.relacion, acepto: true })
      setListo(true)
    } catch (e: any) {
      setError(e.message)
    } finally { setEnviando(false) }
  }

  const input = 'w-full px-3 py-3 bg-white border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-brand-500'

  if (!info && !error) return <Caja><div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-gray-300 animate-spin" /></div></Caja>
  if (!info) return <Caja><Mensaje icon="error" titulo="No pudimos abrir el enlace" texto={error} /></Caja>
  if (listo || info.estado === 'FIRMADO') return <Caja><Mensaje icon="ok" titulo="¡Listo, gracias!" texto={`El consentimiento quedó firmado y guardado en ${info.consultorio || 'el consultorio'}.`} /></Caja>
  if (info.estado === 'ANULADO') return <Caja><Mensaje icon="error" titulo="Este consentimiento ya no está vigente" texto="Consultá con el consultorio." /></Caja>
  if (info.vencido) return <Caja><Mensaje icon="error" titulo="El enlace venció" texto="Pedile uno nuevo al consultorio." /></Caja>

  return (
    <Caja>
      <div>
        <p className="text-sm text-gray-500">{info.consultorio}</p>
        <h1 className="text-xl font-bold text-gray-900">{info.titulo}</h1>
        <p className="text-sm text-gray-500">Paciente: {info.paciente}{info.profesional ? ` · ${info.profesional}` : ''}</p>
      </div>
      <article className="bg-white rounded-2xl border border-gray-200 p-5 text-[15px] leading-relaxed text-gray-800 whitespace-pre-wrap">{info.texto}</article>
      <section className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
        <h2 className="font-semibold text-gray-900">Firma</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={firmante.relacion} onChange={(e) => setFirmante((f) => ({ ...f, relacion: e.target.value }))} className={input} aria-label="Quién firma">
            {['Paciente', 'Madre', 'Padre', 'Tutor/a', 'Representante'].map((r) => <option key={r}>{r}</option>)}
          </select>
          <input value={firmante.nombre} onChange={(e) => setFirmante((f) => ({ ...f, nombre: e.target.value }))} className={input} placeholder="Nombre y apellido" />
          <input value={firmante.dni} onChange={(e) => setFirmante((f) => ({ ...f, dni: e.target.value.replace(/\D/g, '') }))} className={input} placeholder="DNI" inputMode="numeric" />
        </div>
        <SignaturePad ref={pad} height={200} onChange={(empty) => setConFirma(!empty)} />
        <label className="flex items-start gap-3 text-[15px] text-gray-700">
          <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-1 w-5 h-5 rounded" />
          Leí el texto completo, pude hacer preguntas y doy mi consentimiento.
        </label>
        {error && <p className="text-sm text-red-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
        <button onClick={firmar} disabled={enviando || !acepto || !conFirma || firmante.nombre.trim().length < 3}
          className="w-full py-4 bg-brand-600 text-white text-base font-semibold rounded-xl hover:bg-brand-700 disabled:opacity-50">
          {enviando ? 'Enviando…' : 'Firmar'}
        </button>
        <p className="text-xs text-gray-400">Se guarda la firma con la fecha y la hora. El documento firmado no se puede modificar.</p>
      </section>
    </Caja>
  )
}

function Caja({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-slate-50 px-4 py-6 sm:py-10"><div className="max-w-2xl mx-auto space-y-4">{children}</div></main>
}

function Mensaje({ icon, titulo, texto }: { icon: 'ok' | 'error'; titulo: string; texto: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 mt-10">
      {icon === 'ok' ? <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" /> : <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />}
      <h1 className="text-xl font-bold text-gray-900">{titulo}</h1>
      <p className="text-gray-600">{texto}</p>
    </div>
  )
}

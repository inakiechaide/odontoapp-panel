'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { publicApi } from '@/lib/public-api'
import { AnamnesisFields, type AnamnesisData } from '@/components/patients/anamnesis'

interface Info { paciente: string; consultorio: string; usado: boolean; vencido: boolean }

export default function AnamnesisPublicaPage() {
  const { token } = useParams<{ token: string }>()
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState('')
  const [f, setF] = useState<AnamnesisData>({ flags: {}, detalles: {}, alergias: [] })
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    publicApi<Info>(`/anamnesis/${token}`).then(setInfo).catch((e) => setError(e.message))
  }, [token])

  async function enviar() {
    setEnviando(true); setError('')
    try {
      await publicApi(`/anamnesis/${token}`, { data: f })
      setListo(true)
      window.scrollTo({ top: 0 })
    } catch (e: any) {
      setError(e.message)
    } finally { setEnviando(false) }
  }

  const wrap = (c: React.ReactNode) => <main className="min-h-screen bg-slate-50 px-3 sm:px-4 py-6 sm:py-10"><div className="max-w-3xl mx-auto space-y-4">{c}</div></main>
  const msg = (ok: boolean, t: string, d: string) => wrap(
    <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 mt-10">
      {ok ? <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" /> : <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />}
      <h1 className="text-xl font-bold text-gray-900">{t}</h1>
      <p className="text-gray-600">{d}</p>
    </div>,
  )

  if (!info && !error) return wrap(<div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-gray-300 animate-spin" /></div>)
  if (!info) return msg(false, 'No pudimos abrir el enlace', error)
  if (listo || info.usado) return msg(true, '¡Gracias!', 'Recibimos tus datos de salud. El profesional los va a revisar con vos en la consulta.')
  if (info.vencido) return msg(false, 'El enlace venció', 'Pedile uno nuevo al consultorio.')

  return wrap(
    <>
      <div>
        <p className="text-sm text-gray-500">{info.consultorio}</p>
        <h1 className="text-xl font-bold text-gray-900">Hola {info.paciente}: contanos sobre tu salud</h1>
        <p className="text-sm text-gray-600 mt-1">Son 2 minutos. Esta información es confidencial y ayuda a atenderte de forma segura.</p>
      </div>
      <AnamnesisFields f={f} setF={setF} paciente />
      {error && <p className="text-sm text-red-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
      <button onClick={enviar} disabled={enviando} className="w-full py-4 bg-brand-600 text-white text-base font-semibold rounded-xl hover:bg-brand-700 disabled:opacity-50">
        {enviando ? 'Enviando…' : 'Enviar'}
      </button>
    </>,
  )
}

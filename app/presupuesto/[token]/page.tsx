'use client'

// Presupuesto que abre el paciente desde WhatsApp: lo ve y lo acepta
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { publicApi } from '@/lib/public-api'
import { formatDate, money } from '@/lib/utils'

export default function PresupuestoPublicoPage() {
  const { token } = useParams<{ token: string }>()
  const [b, setB] = useState<any>(null)
  const [error, setError] = useState('')
  const [nombre, setNombre] = useState('')
  const [dni, setDni] = useState('')
  const [acepto, setAcepto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    publicApi(`/budgets/${token}`).then((d) => { setB(d); setNombre(d.paciente ?? '') }).catch((e) => setError(e.message))
  }, [token])

  async function aceptar() {
    setEnviando(true); setError('')
    try { await publicApi(`/budgets/${token}/aceptar`, { nombre, dni, acepto: true }); setListo(true); window.scrollTo({ top: 0 }) }
    catch (e: any) { setError(e.message) }
    finally { setEnviando(false) }
  }

  const wrap = (c: React.ReactNode) => <main className="min-h-screen bg-slate-50 px-3 sm:px-4 py-6 sm:py-10"><div className="max-w-2xl mx-auto space-y-4">{c}</div></main>
  const msg = (ok: boolean, t: string, d: string) => wrap(
    <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 mt-10">
      {ok ? <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" /> : <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />}
      <h1 className="text-xl font-bold text-gray-900">{t}</h1>
      <p className="text-gray-600">{d}</p>
    </div>,
  )
  if (!b && !error) return wrap(<div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-gray-300 animate-spin" /></div>)
  if (!b) return msg(false, 'No pudimos abrir el presupuesto', error)
  if (listo || b.estado === 'ACEPTADO') return msg(true, '¡Presupuesto aceptado!', `Gracias. ${b.consultorio?.nombre || 'El consultorio'} ya lo tiene registrado y se va a comunicar para coordinar los turnos.`)
  if (b.estado === 'RECHAZADO') return msg(false, 'Este presupuesto ya no está vigente', 'Consultá con el consultorio por uno actualizado.')

  const sub = b.items.reduce((a: number, i: any) => a + i.subtotal, 0)
  const input = 'w-full px-3 py-3 bg-white border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-brand-500'
  return wrap(
    <>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {b.consultorio?.logoUrl && <img src={b.consultorio.logoUrl} alt="" className="h-12 w-auto object-contain" />}
        <div>
          <p className="font-semibold text-gray-900">{b.consultorio?.nombre}</p>
          <p className="text-xs text-gray-500">{[b.consultorio?.direccion, b.consultorio?.telefono].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold text-gray-900">Presupuesto N° {String(b.numero).padStart(5, '0')}</h1>
          <p className="text-sm text-gray-500">{formatDate(b.fecha)}{b.validoHasta ? ` · válido hasta ${formatDate(String(b.validoHasta).slice(0, 10))}` : ''}</p>
        </div>
        <p className="text-sm text-gray-600">Paciente: <b className="text-gray-900">{b.paciente}</b></p>
        <ul className="divide-y divide-gray-100 border-y border-gray-100">
          {b.items.map((i: any, k: number) => (
            <li key={k} className="flex items-start gap-3 py-2.5 text-sm">
              <div className="flex-1">
                <p className="text-gray-900">{i.descripcion}{i.cantidad > 1 ? ` × ${i.cantidad}` : ''}</p>
                {i.dientes?.length > 0 && <p className="text-xs text-gray-500">Piezas {i.dientes.join(', ')}</p>}
              </div>
              <span className="font-medium text-gray-900">{money(i.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="text-right space-y-0.5">
          {b.descuento > 0 && <p className="text-sm text-gray-500">Subtotal {money(sub)} · Descuento − {money(b.descuento)}</p>}
          <p className="text-2xl font-bold text-gray-900">{money(b.total)}</p>
          {b.cuotas > 1 && <p className="text-sm text-gray-600">{b.cuotas} cuotas de {money(b.total / b.cuotas)}</p>}
        </div>
        {b.formaPago && <p className="text-sm text-gray-700"><b>Forma de pago:</b> {b.formaPago}</p>}
        {b.notas && <p className="text-sm text-gray-700"><b>Notas:</b> {b.notas}</p>}
        {b.condiciones && <p className="text-xs text-gray-500 whitespace-pre-wrap leading-relaxed">{b.condiciones}</p>}
      </div>
      {b.vencido ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">Este presupuesto venció. Pedile uno actualizado al consultorio.</div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Aceptar el presupuesto</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" className={input} />
            <input value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))} placeholder="DNI" inputMode="numeric" className={input} />
          </div>
          <label className="flex items-start gap-3 text-[15px] text-gray-700">
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-1 w-5 h-5 rounded" />
            Leí el presupuesto y sus condiciones, y lo acepto.
          </label>
          {error && <p className="text-sm text-red-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
          <button onClick={aceptar} disabled={enviando || !acepto || nombre.trim().length < 3} className="w-full py-4 bg-brand-600 text-white text-base font-semibold rounded-xl hover:bg-brand-700 disabled:opacity-50">
            {enviando ? 'Enviando…' : 'Aceptar presupuesto'}
          </button>
          <p className="text-xs text-gray-400">Se registra la fecha, la hora y tu nombre. Si tenés dudas, escribile al consultorio antes de aceptar.</p>
        </div>
      )}
    </>,
  )
}

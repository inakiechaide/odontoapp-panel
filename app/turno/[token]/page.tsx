'use client'

// El paciente ve su turno pedido por internet y puede cancelarlo
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { AlertCircle, CalendarCheck, CalendarX, Loader2 } from 'lucide-react'
import { publicApi } from '@/lib/public-api'

const fechaLarga = (iso: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

export default function TurnoPage() {
  const { token } = useParams<{ token: string }>()
  const [t, setT] = useState<any>(null)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [cargando, setCargando] = useState(false)

  const cargar = () => publicApi(`/reservas/turno/${token}`).then(setT).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function cancelar() {
    setCargando(true); setError('')
    try { await publicApi(`/reservas/turno/${token}/cancelar`, {}); setConfirmando(false); await cargar() }
    catch (e: any) { setError(e.message) } finally { setCargando(false) }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-3 sm:px-4 py-6 sm:py-10">
      <div className="max-w-md mx-auto space-y-4">
        {!t && !error && <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-gray-300 animate-spin" /></div>}
        {!t && error && (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 mt-10">
            <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
            <p className="text-gray-700">{error}</p>
          </div>
        )}
        {t && (
          <>
            <div>
              <p className="font-semibold text-gray-900">{t.consultorio?.nombre}</p>
              <p className="text-xs text-gray-500">{[t.consultorio?.direccion, t.consultorio?.localidad, t.consultorio?.telefono].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4 text-center">
              {t.estado === 'CANCELADO' ? <CalendarX className="w-12 h-12 text-gray-400 mx-auto" /> : <CalendarCheck className="w-12 h-12 text-brand-600 mx-auto" />}
              <div>
                <p className="text-sm text-gray-500">{t.paciente ? `${t.paciente}, tu turno` : 'Tu turno'}</p>
                <p className={`text-xl font-bold first-letter:uppercase ${t.estado === 'CANCELADO' ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{fechaLarga(t.fechaHora)} hs</p>
                <p className="text-gray-700">con {t.profesional}</p>
                {t.lugar && <p className="text-sm text-gray-600 mt-1"><b>{t.lugar.nombre}</b>{t.lugar.direccion ? ` · ${[t.lugar.direccion, t.lugar.localidad].filter(Boolean).join(', ')}` : ''}{t.lugar.indicaciones ? <><br /><span className="text-xs">{t.lugar.indicaciones}</span></> : null}</p>}
              </div>
              <p className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${t.estado === 'CANCELADO' ? 'bg-gray-100 text-gray-600' : t.estado === 'POR_CONFIRMAR' ? 'bg-amber-50 text-amber-800' : 'bg-green-50 text-green-800'}`}>
                {t.estado === 'CANCELADO' ? 'Cancelado' : t.estado === 'POR_CONFIRMAR' ? 'Esperando confirmación del consultorio' : 'Confirmado'}
              </p>
              {t.estado !== 'CANCELADO' && t.comoLlegar && <a href={t.comoLlegar} target="_blank" rel="noreferrer" className="block w-full py-3 bg-brand-600 text-white font-semibold rounded-xl hover:bg-brand-700">Cómo llegar</a>}
              {t.puedeCancelar && !confirmando && (
                <button onClick={() => setConfirmando(true)} className="w-full py-3 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50">No puedo ir, cancelar turno</button>
              )}
              {confirmando && (
                <div className="space-y-2">
                  <p className="text-sm text-gray-700">¿Seguro que querés cancelarlo? El horario queda libre para otra persona.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => setConfirmando(false)} className="py-3 border border-gray-300 rounded-xl text-gray-700">Volver</button>
                    <button onClick={cancelar} disabled={cargando} className="py-3 bg-red-600 text-white rounded-xl font-semibold disabled:opacity-50">{cargando ? 'Cancelando…' : 'Sí, cancelar'}</button>
                  </div>
                </div>
              )}
              {!t.puedeCancelar && t.estado !== 'CANCELADO' && <p className="text-xs text-gray-500">Si no podés ir, avisanos por WhatsApp.</p>}
              {error && <p className="text-sm text-red-700">{error}</p>}
            </div>
          </>
        )}
      </div>
    </main>
  )
}

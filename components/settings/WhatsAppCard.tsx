'use client'

import { useEffect } from 'react'
import { RefreshCw, Smartphone, WifiOff, CheckCircle2, Loader2 } from 'lucide-react'
import { useWhatsappEstado } from '@/lib/whatsapp'

// Conexión del número de WhatsApp del consultorio (recordatorios, confirmaciones, mensajes y bot)
export default function WhatsAppCard() {
  const { data: wa, refetch, isRefetching, isLoading } = useWhatsappEstado(10_000)

  // El servicio de WhatsApp se duerme si nadie lo usa: se lo despierta mientras esta pantalla está abierta
  useEffect(() => {
    if (wa?.connected) return
    const wake = () => { fetch('https://odontoapp-whatsapp.onrender.com/health', { mode: 'no-cors' }).catch(() => {}) }
    wake()
    const t = setInterval(wake, 15_000)
    return () => clearInterval(t)
  }, [wa?.connected])

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-semibold text-gray-900">Número de WhatsApp</h2>
          <p className="text-sm text-gray-500 mt-0.5">Por este número salen los recordatorios, los pedidos de confirmación y los mensajes del panel.</p>
        </div>
        <button onClick={() => refetch()} disabled={isRefetching} title="Actualizar" aria-label="Actualizar estado"
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0">
          <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-gray-500 p-4"><Loader2 className="w-4 h-4 animate-spin" /> Consultando el estado…</div>
      ) : wa?.connected ? (
        <div className="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-200">
          <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />
          <div className="min-w-0">
            <p className="font-medium text-green-800">Conectado</p>
            {wa.phone && <p className="text-sm text-green-700 flex items-center gap-1"><Smartphone className="w-3.5 h-3.5" /> {wa.phone}</p>}
          </div>
        </div>
      ) : wa?.qrDataUrl || wa?.qr ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-amber-50 rounded-xl border border-amber-200">
            <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-800"><b>Desconectado.</b> Mientras no lo conectes, no sale ningún mensaje.</p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-5 p-5 border border-dashed border-gray-300 rounded-xl">
            {wa.qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={wa.qrDataUrl} alt="Código QR para vincular WhatsApp" className="w-48 h-48 rounded-lg border border-gray-100 shrink-0" />
            ) : (
              <pre className="text-[10px] leading-none bg-gray-50 p-2 rounded-lg overflow-auto max-h-48 max-w-full">{wa.qr}</pre>
            )}
            <ol className="text-sm text-gray-700 space-y-2 list-decimal list-inside">
              <li>Abrí WhatsApp en el celular del consultorio.</li>
              <li>Tocá <b>⋮</b> (o Configuración en iPhone) → <b>Dispositivos vinculados</b>.</li>
              <li>Tocá <b>Vincular un dispositivo</b> y escaneá este código.</li>
              <li className="list-none text-xs text-gray-400 pt-1">El código se renueva solo cada 20 segundos.</li>
            </ol>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
          <Loader2 className="w-5 h-5 text-gray-400 animate-spin shrink-0" />
          <p className="text-sm text-gray-600">Iniciando el servicio de WhatsApp. El código para vincular aparece en menos de un minuto.</p>
        </div>
      )}
    </div>
  )
}

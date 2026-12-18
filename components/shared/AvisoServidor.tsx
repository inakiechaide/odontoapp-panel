'use client'

import { Loader2 } from 'lucide-react'
import { useConexion } from '@/lib/conexion'

// Aviso cuando el servidor tarda (por ejemplo, al "despertar" después de un rato sin uso)
export function AvisoServidor() {
  const { lentas, reintentando } = useConexion()
  if (!lentas && !reintentando) return null
  return (
    <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[95] flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-gray-900 text-white text-sm shadow-lg max-w-[92vw]">
      <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
      <span>{reintentando ? 'El servidor está despertando, reintentando… (puede tardar hasta un minuto)' : 'Conectando con el servidor…'}</span>
    </div>
  )
}

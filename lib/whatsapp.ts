import { toast } from 'sonner'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { waLink } from '@/lib/utils'

// Único lugar del panel que manda WhatsApp por el número del consultorio.
// Solo dice "enviado" si el servidor confirmó que salió; si WhatsApp no está conectado lo avisa
// y ofrece mandarlo a mano desde el WhatsApp de la compu o el celular.
export type ResultadoWA = 'enviado' | 'no-conectado' | 'error'

// Estado de la conexión, compartido por todo el panel (una sola consulta en caché)
export function useWhatsappEstado(refetchInterval?: number) {
  return useQuery<{ connected: boolean; qr: string | null; qrDataUrl?: string; phone?: string }>({
    queryKey: ['whatsapp', 'status'],
    queryFn: async () => (await api.get('/whatsapp/status')).data,
    staleTime: 30_000,
    refetchInterval,
  })
}

export async function whatsappConectado(): Promise<boolean> {
  try { return !!(await api.get('/whatsapp/status')).data?.connected } catch { return false }
}

export async function enviarWhatsApp(phone: string, message: string, opciones: { exito?: string; silencioso?: boolean } = {}): Promise<ResultadoWA> {
  try {
    await api.post('/whatsapp/send', { phone, message })
    if (!opciones.silencioso) toast.success(opciones.exito ?? 'Mensaje enviado por WhatsApp')
    return 'enviado'
  } catch (e: any) {
    const noConectado = e?.response?.status === 503
    if (!opciones.silencioso) avisarNoEnviado(phone, message, noConectado)
    return noConectado ? 'no-conectado' : 'error'
  }
}

export function avisarNoEnviado(phone: string, message: string, noConectado = true) {
  const link = waLink(phone, message)
  toast.error(noConectado ? 'No se envió: WhatsApp no está conectado' : 'No se pudo enviar el WhatsApp', {
    description: noConectado ? 'Conectalo en Configuración, o mandalo a mano.' : undefined,
    action: link ? { label: 'Mandar a mano', onClick: () => window.open(link, '_blank') } : undefined,
    duration: 10000,
  })
}

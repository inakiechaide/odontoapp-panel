import { useQuery, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'

export interface PlanItem {
  id: string
  patientId: string
  treatmentId: string | null
  nombre: string
  descripcion: string | null
  status: 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADO' | 'CANCELADO' | 'PAUSADO'
  origen: string | null
  marcaTipo: string | null
  dientesAfectados: number[]
  cara: string | null
  precio: number | null
  presupuestoArs: string | null
  sesionesTotal: number | null
  sesionesCompletadas: number
  notasClinicas: string | null
  anulado: boolean
  anuladoMotivo: string | null
  completadoAt: string | null
  evolutionId: string | null
  createdAt: string
  updatedAt: string
  abierto: boolean
  enPresupuestoAceptado: boolean
  presupuestos: { id: string; numero: number; estado: string }[]
  requiereConsentimiento: boolean
  consentimiento: { id: string; estado: string; titulo: string; firmadoAt: string | null; token: string } | null
  treatment: { id: string; nombre: string; plantillaEvolucion: string | null; requiereConsentimiento: boolean } | null
}

export interface DocTemplate { id: string; tipo: string; nombre: string; texto: string; treatmentId: string | null }

export interface ConsentRow {
  id: string; titulo: string; estado: string; planItemId: string | null; firmanteNombre: string | null; firmanteRelacion: string | null
  firmadoAt: string | null; firmaCanal: string | null; hashTexto: string | null; hashPdf: string | null; pdfAttachmentId: string | null
  profesionalNombre: string | null; createdAt: string; anuladoMotivo: string | null; token: string; tokenExpira: string
}

export interface AttachmentRow {
  id: string; nombreArchivo: string; categoria: string | null; url: string | null; mimeType: string | null
  referenciaId: string | null; createdAt: string
}

export const usePlan = (patientId: string) =>
  useQuery<PlanItem[]>({
    queryKey: ['patient-plan', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/plan`)).data,
    enabled: !!patientId,
  })

export const useTemplates = (tipo?: string) =>
  useQuery<DocTemplate[]>({
    queryKey: ['doc-templates', tipo ?? 'all'],
    queryFn: async () => (await api.get('/document-templates', { params: tipo ? { tipo } : {} })).data,
    staleTime: 5 * 60_000,
  })

export const useConsents = (patientId: string) =>
  useQuery<ConsentRow[]>({
    queryKey: ['patient-consents', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/consents`)).data,
    enabled: !!patientId,
  })

export const useAttachments = (patientId: string) =>
  useQuery<AttachmentRow[]>({
    queryKey: ['attachments', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/attachments`)).data,
    enabled: !!patientId,
    staleTime: 30 * 60_000, // las URLs firmadas duran 1 h
  })

export const useEvolutions = (patientId: string) =>
  useQuery<any[]>({
    queryKey: ['patient-evolutions', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/evolutions`)).data,
    enabled: !!patientId,
  })

// Refresca todo lo clínico del paciente después de una acción
export function useRefreshPatient(patientId: string) {
  const qc = useQueryClient()
  return (...keys: string[]) => {
    const all = keys.length ? keys : ['patient-plan', 'patient-evolutions', 'odontogram', 'odontogram-history', 'attachments', 'patient-consents', 'patient-account', 'patient-budgets', 'patient-anamnesis']
    all.forEach((k) => qc.invalidateQueries({ queryKey: [k, patientId] }))
    qc.invalidateQueries({ queryKey: ['patients', patientId] })
  }
}

// Sube una foto/archivo del paciente
export async function subirArchivo(patientId: string, file: File | Blob, categoria: string, referenciaId?: string | null, nombre?: string) {
  const fd = new FormData()
  fd.append('file', file, nombre ?? (file as File).name ?? `foto-${Date.now()}.jpg`)
  fd.append('categoria', categoria)
  if (referenciaId) fd.append('referenciaId', referenciaId)
  return (await api.post(`/patients/${patientId}/attachments`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data
}

// Reduce fotos de cámara (4000 px, varios MB) a ~1600 px JPEG antes de subir
export async function comprimirImagen(file: File, max = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

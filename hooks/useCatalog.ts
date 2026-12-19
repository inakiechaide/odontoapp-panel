import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { INSURANCE_LABELS } from '@/lib/utils'

export interface ObraSocialItem {
  id: string
  codigo: string
  nombre: string
  planes: string[]
  activo: boolean
}

// Obras sociales cargadas en la sección "Obras Sociales" (fuente única).
// Si la API no responde, cae en la lista fija histórica.
export function useObrasSociales() {
  const q = useQuery<ObraSocialItem[]>({
    queryKey: ['obras-sociales'],
    queryFn: async () => {
      const r = await api.get('/obras-sociales')
      const body = r.data
      return (Array.isArray(body) ? body : body?.data ?? []) as ObraSocialItem[]
    },
    staleTime: 5 * 60_000,
  })
  const lista = q.data ?? []
  const labels: Record<string, string> = { ...INSURANCE_LABELS }
  lista.forEach((o) => (labels[o.codigo] = o.nombre))
  const activas = lista.filter((o) => o.activo !== false)
  const opciones = activas.length
    ? activas.map((o) => ({ value: o.codigo, label: o.nombre, planes: o.planes ?? [] }))
    : Object.entries(INSURANCE_LABELS)
        .filter(([v]) => v !== 'PARTICULAR')
        .map(([value, label]) => ({ value, label, planes: [] as string[] }))
  const label = (codigo?: string | null) => (codigo ? labels[codigo] ?? codigo : 'Particular')
  return { ...q, lista, opciones, label }
}

export interface TreatmentItem {
  id: string
  nombre: string
  duracionMin?: number | null
  precioArs?: string | number | null
  codigoNomenclador?: string | null
}

export function useTreatmentsCatalog() {
  return useQuery<TreatmentItem[]>({
    queryKey: ['treatments-catalog'],
    queryFn: async () => (await api.get('/treatments')).data,
    staleTime: 5 * 60_000,
  })
}

export interface DentistItem {
  id: string
  matricula?: string | null
  especialidad?: string | null
  colorAgenda?: string | null
  user?: { nombre?: string; apellido?: string; active?: boolean }
  nombre?: string
  apellido?: string
  schedules?: any[]
}

export function dentistName(d?: DentistItem | null) {
  if (!d) return 'Profesional'
  const n = `${d.user?.nombre ?? d.nombre ?? ''} ${d.user?.apellido ?? d.apellido ?? ''}`.trim()
  return n || 'Profesional'
}

export function useDentists() {
  return useQuery<DentistItem[]>({
    queryKey: ['dentists'],
    queryFn: async () => {
      const r = await api.get('/dentists')
      return Array.isArray(r.data) ? r.data : r.data?.data ?? []
    },
    staleTime: 5 * 60_000,
  })
}

export interface Sede { id: string; nombre: string; direccion: string | null; localidad: string | null; telefono?: string | null; indicaciones?: string | null; mapsUrl?: string | null; comoLlegar?: string | null }

// Lugares de atención (consultorios). Fuente única en todo el panel.
export function useSedes() {
  return useQuery<Sede[]>({ queryKey: ['sedes'], queryFn: async () => (await api.get('/sedes')).data, staleTime: 60_000 })
}

export interface ClinicSettings {
  id: string | null
  nombre: string | null
  direccion: string | null
  localidad: string | null
  telefono: string | null
  email: string | null
  cuit: string | null
  logoUrl: string | null
  recetaUrl: string | null
}

export function useClinic() {
  return useQuery<ClinicSettings>({
    queryKey: ['clinic-settings'],
    queryFn: async () => (await api.get('/settings/clinic')).data,
    staleTime: 5 * 60_000,
    retry: 1,
  })
}

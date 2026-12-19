import type { Metadata } from 'next'
import { datosEnlaceTurno } from '@/lib/clinica-publica'

// Vista previa del enlace del turno: día, hora, profesional y en qué consultorio es
export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const d = await datosEnlaceTurno(params.token)
  const title = d?.titulo ?? 'Tu turno'
  const description = d?.descripcion ?? 'Mirá los datos de tu turno o cancelalo si no podés ir.'
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: 'website', locale: 'es_AR' },
    robots: { index: false, follow: false },
  }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

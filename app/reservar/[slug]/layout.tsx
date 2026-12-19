import type { Metadata } from 'next'
import { datosEnlaceTurnos } from '@/lib/clinica-publica'

// Título y descripción que se ven al compartir el enlace (WhatsApp, Instagram, Google)
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const d = await datosEnlaceTurnos(params.slug)
  const nombre = d?.nombre ?? 'Consultorio odontológico'
  const title = `Pedí tu turno · ${nombre}`
  const description = d
    ? `Elegí día y horario y reservá tu turno online${d.profesionales.length === 1 ? ` con ${d.profesionales[0]}` : ''}${d.lugar ? ` · ${d.lugar}` : ''}. Rápido y sin llamar.`
    : 'Elegí día y horario y reservá tu turno online. Rápido y sin llamar.'
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: 'website', locale: 'es_AR', siteName: nombre },
    twitter: { card: 'summary_large_image', title, description },
    robots: { index: false, follow: false },
  }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

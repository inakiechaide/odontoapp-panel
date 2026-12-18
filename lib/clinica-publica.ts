// Datos públicos del consultorio para el texto y la imagen que muestra WhatsApp al compartir el enlace
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1'

export async function datosEnlaceTurnos(slug: string): Promise<{ nombre: string; lugar: string; profesionales: string[] } | null> {
  try {
    const r = await fetch(`${API_URL}/public/reservas/${encodeURIComponent(slug)}`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) return null
    const d = await r.json()
    return {
      nombre: d.consultorio?.nombre || 'Consultorio odontológico',
      lugar: [d.consultorio?.direccion, d.consultorio?.localidad].filter(Boolean).join(', '),
      profesionales: (d.profesionales ?? []).map((p: any) => p.nombre).filter(Boolean),
    }
  } catch {
    return null
  }
}

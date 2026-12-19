// Datos públicos del consultorio para el texto y la imagen que muestra WhatsApp al compartir el enlace
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1'

export async function datosEnlaceTurnos(slug: string): Promise<{ nombre: string; lugar: string; profesionales: string[] } | null> {
  try {
    const r = await fetch(`${API_URL}/public/reservas/${encodeURIComponent(slug)}`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) return null
    const d = await r.json()
    return {
      nombre: d.consultorio?.nombre || 'Consultorio odontológico',
      lugar: lugares(d),
      profesionales: (d.profesionales ?? []).map((p: any) => p.nombre).filter(Boolean),
    }
  } catch {
    return null
  }
}

// Con varios consultorios se nombran todos ("Berisso y La Plata"); con uno, su dirección
function lugares(d: any): string {
  const cs: any[] = d.consultorios ?? []
  if (cs.length > 1) {
    const n = Array.from(new Set(cs.map((c) => c.localidad || c.nombre).filter(Boolean)))
    return n.length > 1 ? `Consultorios en ${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : `${cs.length} consultorios en ${n[0] ?? ''}`.trim()
  }
  const c = cs[0] ?? d.consultorio
  return [c?.direccion, c?.localidad].filter(Boolean).join(', ')
}

// Datos públicos del consultorio para el texto y la imagen que muestra WhatsApp al compartir el enlace
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1'

export async function datosEnlaceTurnos(slug: string): Promise<{ nombre: string; lugar: string; profesionales: string[] } | null> {
  try {
    const r = await fetch(`${API_URL}/public/reservas/${encodeURIComponent(slug)}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(6000) })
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

// Datos del turno para la vista previa del enlace "Tu turno" (sin el nombre del paciente)
export async function datosEnlaceTurno(token: string): Promise<{ titulo: string; descripcion: string } | null> {
  try {
    const r = await fetch(`${API_URL}/public/reservas/turno/${encodeURIComponent(token)}`, { cache: 'no-store', signal: AbortSignal.timeout(6000) })
    if (!r.ok) return null
    const t = await r.json()
    const cuando = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t.fechaHora))
    const l = t.lugar ?? t.consultorio
    const donde = l ? [t.lugar?.nombre, [l.direccion, l.localidad].filter(Boolean).join(', ')].filter(Boolean).join(' · ') : ''
    const estado = t.estado === 'CANCELADO' ? 'Turno cancelado' : t.estado === 'POR_CONFIRMAR' ? 'Turno por confirmar' : 'Tu turno'
    return {
      titulo: `${estado} · ${t.consultorio?.nombre ?? 'Consultorio'}`,
      descripcion: `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)} hs${t.profesional ? ` con ${t.profesional}` : ''}${donde ? ` · ${donde}` : ''}. Mirá los datos o cancelalo si no podés ir.`,
    }
  } catch {
    return null
  }
}

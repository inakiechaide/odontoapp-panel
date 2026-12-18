import { ImageResponse } from 'next/og'
import { datosEnlaceTurnos } from '@/lib/clinica-publica'

// Imagen de vista previa del enlace de turnos
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Pedí tu turno online'

export default async function Imagen({ params }: { params: { slug: string } }) {
  const d = await datosEnlaceTurnos(params.slug)
  const nombre = d?.nombre ?? 'Consultorio odontológico'
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: 'linear-gradient(135deg, #f0fdfa 0%, #ffffff 55%, #ecfeff 100%)', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: '#0d9488', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <div style={{ width: 40, height: 8, borderRadius: 4, background: 'white' }} />
            <div style={{ width: 40, height: 22, borderRadius: 5, border: '4px solid white' }} />
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, color: '#0f172a' }}>{nombre}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 84, fontWeight: 800, color: '#0f172a', lineHeight: 1.05 }}>Pedí tu turno online</div>
          <div style={{ fontSize: 36, color: '#475569' }}>Elegí día y horario en un minuto, sin llamar.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 30, color: '#64748b' }}>{d?.lugar || ''}</div>
          <div style={{ display: 'flex', background: '#0d9488', color: 'white', fontSize: 34, fontWeight: 700, padding: '18px 36px', borderRadius: 18 }}>Reservar turno</div>
        </div>
      </div>
    ),
    size,
  )
}

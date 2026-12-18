import { ImageResponse } from 'next/og'

// Imagen de vista previa del enlace del panel
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'OdontoApp · Gestión del consultorio'

export default function Imagen() {
  const items = ['Agenda y turnos por internet', 'Historia clínica y odontograma', 'Presupuestos y caja', 'Recordatorios por WhatsApp']
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: 'linear-gradient(135deg, #0f766e 0%, #0d9488 60%, #14b8a6 100%)', color: 'white', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <div style={{ width: 76, height: 76, borderRadius: 20, background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="50" height="50" viewBox="0 0 64 64"><path d="M22 14c-6 0-10 5-9 12 1 6 3 9 4 16 1 6 2 10 5 10s3-5 4-9c1-3 2-5 6-5s5 2 6 5c1 4 1 9 4 9s4-4 5-10c1-7 3-10 4-16 1-7-3-12-9-12-4 0-6 2-10 2s-6-2-10-2z" fill="#0d9488" /></svg>
          </div>
          <div style={{ fontSize: 46 }}>OdontoApp</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div style={{ fontSize: 76, lineHeight: 1.05 }}>Tu consultorio, en orden</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {items.map((t) => (
              <div key={t} style={{ display: 'flex', fontSize: 28, padding: '10px 22px', borderRadius: 999, background: 'rgba(255,255,255,0.16)', border: '2px solid rgba(255,255,255,0.35)' }}>{t}</div>
            ))}
          </div>
        </div>
        <div style={{ fontSize: 28, opacity: 0.85 }}>Ingresá al panel del consultorio</div>
      </div>
    ),
    size,
  )
}

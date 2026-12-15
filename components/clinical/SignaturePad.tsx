'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'

export interface SignaturePadHandle {
  toDataURL: () => string | null
  clear: () => void
  isEmpty: () => boolean
}

// Firma con el dedo, lápiz o mouse. Devuelve un PNG recortado al trazo.
export const SignaturePad = forwardRef<SignaturePadHandle, { height?: number; onChange?: (empty: boolean) => void }>(
  function SignaturePad({ height = 200, onChange }, ref) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const drawing = useRef(false)
    const last = useRef<{ x: number; y: number } | null>(null)
    const [empty, setEmpty] = useState(true)
    const bounds = useRef({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })

    const setup = () => {
      const c = canvas.current
      if (!c) return
      const ratio = Math.max(window.devicePixelRatio || 1, 1)
      const w = c.offsetWidth
      c.width = w * ratio
      c.height = height * ratio
      const ctx = c.getContext('2d')!
      ctx.scale(ratio, ratio)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#111827'
      ctx.lineWidth = 2.4
      bounds.current = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
      setEmpty(true)
      onChange?.(true)
    }

    useEffect(() => {
      setup()
      const onResize = () => { if (empty) setup() }
      window.addEventListener('resize', onResize)
      return () => window.removeEventListener('resize', onResize)
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const pos = (e: React.PointerEvent) => {
      const r = canvas.current!.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const mark = (p: { x: number; y: number }) => {
      const b = bounds.current
      b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y)
    }

    const down = (e: React.PointerEvent) => {
      e.preventDefault()
      canvas.current!.setPointerCapture(e.pointerId)
      drawing.current = true
      const p = pos(e)
      last.current = p
      const ctx = canvas.current!.getContext('2d')!
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#111827'; ctx.fill()
      mark(p)
    }
    const move = (e: React.PointerEvent) => {
      if (!drawing.current || !last.current) return
      e.preventDefault()
      const p = pos(e)
      const ctx = canvas.current!.getContext('2d')!
      ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke()
      last.current = p
      mark(p)
      if (empty) { setEmpty(false); onChange?.(false) }
    }
    const up = () => { drawing.current = false; last.current = null }

    useImperativeHandle(ref, () => ({
      isEmpty: () => empty,
      clear: setup,
      toDataURL: () => {
        const c = canvas.current
        if (!c || empty) return null
        const ratio = c.width / c.offsetWidth
        const b = bounds.current
        const pad = 8
        const x = Math.max(0, (b.x0 - pad) * ratio), y = Math.max(0, (b.y0 - pad) * ratio)
        const w = Math.min(c.width - x, (b.x1 - b.x0 + pad * 2) * ratio), h = Math.min(c.height - y, (b.y1 - b.y0 + pad * 2) * ratio)
        const out = document.createElement('canvas')
        // Tamaño razonable para el PDF (máx. 600 px de ancho)
        const k = Math.min(1, 600 / w)
        out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k))
        out.getContext('2d')!.drawImage(c, x, y, w, h, 0, 0, out.width, out.height)
        return out.toDataURL('image/png')
      },
    }))

    return (
      <div className="relative">
        <canvas
          ref={canvas}
          style={{ height, touchAction: 'none' }}
          className="w-full rounded-xl border-2 border-dashed border-gray-300 bg-white cursor-crosshair"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
          aria-label="Espacio para firmar"
        />
        {empty && <span className="absolute inset-0 flex items-center justify-center text-gray-300 text-sm pointer-events-none">Firmá acá</span>}
        <div className="absolute bottom-2 left-4 right-4 border-b border-gray-300 pointer-events-none" style={{ bottom: 36 }} />
        <button type="button" onClick={setup} className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 text-xs text-gray-600 bg-white/90 border border-gray-200 rounded-lg hover:bg-gray-50">
          <Eraser className="w-3.5 h-3.5" /> Borrar
        </button>
      </div>
    )
  },
)

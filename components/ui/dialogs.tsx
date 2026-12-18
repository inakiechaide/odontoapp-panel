'use client'

// Ventanas de confirmación y de "escribí un dato" con el diseño de la app
// (reemplazan a window.confirm / window.prompt del navegador).
// Uso:  if (!(await confirmar({ titulo: '¿Eliminar?', peligro: true }))) return
//       const motivo = await pedirTexto({ titulo: 'Motivo de la anulación', obligatorio: true })
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { AlertTriangle, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Base { titulo: string; mensaje?: string; aceptar?: string; cancelar?: string; peligro?: boolean }
interface PromptOpts extends Base { etiqueta?: string; placeholder?: string; valor?: string; tipo?: 'texto' | 'numero' | 'importe'; multilinea?: boolean; obligatorio?: boolean }
type Pedido = ({ kind: 'confirm' } & Base) | ({ kind: 'prompt' } & PromptOpts)

const useDialog = create<{ actual: (Pedido & { resolve: (v: any) => void }) | null; set: (p: any) => void }>((set) => ({
  actual: null,
  set: (p) => set({ actual: p }),
}))

export function confirmar(o: Base): Promise<boolean> {
  return new Promise((resolve) => useDialog.getState().set({ kind: 'confirm', ...o, resolve }))
}
export function pedirTexto(o: PromptOpts): Promise<string | null> {
  return new Promise((resolve) => useDialog.getState().set({ kind: 'prompt', ...o, resolve }))
}

export function DialogHost() {
  const { actual, set } = useDialog()
  const [valor, setValor] = useState('')
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!actual) return
    setValor(actual.kind === 'prompt' ? actual.valor ?? '' : '')
    setError('')
    setTimeout(() => (actual.kind === 'prompt' ? inputRef.current?.focus() : okRef.current?.focus()), 30)
  }, [actual])

  if (!actual) return null
  const cerrar = (v: any) => { actual.resolve(v); set(null) }
  const aceptar = () => {
    if (actual.kind === 'confirm') return cerrar(true)
    const v = valor.trim()
    if (actual.obligatorio && !v) { setError('Este dato es obligatorio'); return }
    if ((actual.tipo === 'numero' || actual.tipo === 'importe') && v && !isFinite(Number(v.replace(/\./g, '').replace(',', '.')))) {
      setError('Escribí un número'); return
    }
    cerrar(actual.tipo === 'numero' || actual.tipo === 'importe' ? v.replace(/\./g, '').replace(',', '.') : v)
  }
  const input = 'w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-black/40 animate-in fade-in" onMouseDown={() => cerrar(actual.kind === 'confirm' ? false : null)}>
      <div role="alertdialog" aria-modal="true" aria-label={actual.titulo}
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cerrar(actual.kind === 'confirm' ? false : null)
          if (e.key === 'Enter' && !(actual.kind === 'prompt' && actual.multilinea)) { e.preventDefault(); aceptar() }
        }}>
        <div className="flex items-start gap-3 p-5 pb-3">
          {actual.peligro && (
            <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center flex-shrink-0"><AlertTriangle className="w-5 h-5" /></span>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-gray-900">{actual.titulo}</h2>
            {actual.mensaje && <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{actual.mensaje}</p>}
          </div>
          <button onClick={() => cerrar(actual.kind === 'confirm' ? false : null)} className="p-1 -m-1 text-gray-400 hover:text-gray-600 rounded-lg" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>
        {actual.kind === 'prompt' && (
          <div className="px-5 pb-1">
            {actual.etiqueta && <label className="block text-sm font-medium text-gray-700 mb-1">{actual.etiqueta}</label>}
            {actual.multilinea ? (
              <textarea ref={inputRef} value={valor} onChange={(e) => { setValor(e.target.value); setError('') }} rows={4} placeholder={actual.placeholder} className={cn(input, 'resize-none')} />
            ) : (
              <div className="relative">
                {actual.tipo === 'importe' && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>}
                <input ref={inputRef} value={valor} onChange={(e) => { setValor(e.target.value); setError('') }} placeholder={actual.placeholder}
                  inputMode={actual.tipo === 'numero' || actual.tipo === 'importe' ? 'decimal' : undefined}
                  className={cn(input, actual.tipo === 'importe' && 'pl-7')} />
              </div>
            )}
            {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
          </div>
        )}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 p-5 pt-4">
          <button onClick={() => cerrar(actual.kind === 'confirm' ? false : null)} className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50">
            {actual.cancelar ?? 'Cancelar'}
          </button>
          <button ref={okRef} onClick={aceptar}
            className={cn('px-4 py-2.5 rounded-xl text-sm font-semibold text-white', actual.peligro ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700')}>
            {actual.aceptar ?? (actual.kind === 'confirm' ? 'Aceptar' : 'Guardar')}
          </button>
        </div>
      </div>
    </div>
  )
}

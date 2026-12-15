'use client'

// Dictado por voz para el odontograma: escucha, interpreta y propone marcas
// que el profesional confirma antes de aplicarlas.
import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, X, Check, Keyboard } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { prestacionLabel, type OdontogramMark } from './Odontogram'
import { interpretar, type Propuesta } from './dictado'

const CARA_TXT: Record<string, string> = { O: 'oclusal', M: 'mesial', D: 'distal', V: 'vestibular', L: 'lingual/palatino', TODO: '', APICE: 'ápice', FURCA: '', MARGEN: '', INTER: '', UNIDA: '' }

export function DictadoOdontograma({ onAplicar, onCerrar }: { onAplicar: (marks: OdontogramMark[]) => void; onCerrar: () => void }) {
  const [escuchando, setEscuchando] = useState(false)
  const [texto, setTexto] = useState('')
  const [parcial, setParcial] = useState('')
  const [props, setProps] = useState<Propuesta[]>([])
  const [noEnt, setNoEnt] = useState<string[]>([])
  const [escribir, setEscribir] = useState(false)
  const rec = useRef<any>(null)
  const soportado = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)

  // Cada frase nueva se interpreta y se suma a lo propuesto
  const procesar = (frase: string) => {
    const r = interpretar(frase)
    if (r.propuestas.length) {
      setProps((prev) => {
        const m = new Map(prev.map((p) => [`${p.mark.diente}-${p.mark.cara}`, p]))
        r.propuestas.forEach((p) => m.set(`${p.mark.diente}-${p.mark.cara}`, p))
        return Array.from(m.values()).sort((a, b) => a.mark.diente - b.mark.diente)
      })
    }
    if (r.noEntendido.length) setNoEnt((n) => [...n, ...r.noEntendido].slice(-4))
  }

  function empezar() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) { setEscribir(true); return toast.error('El dictado no está disponible en este navegador (usá Chrome). Podés escribirlo.') }
    const r = new SR()
    r.lang = 'es-AR'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e: any) => {
      let tmp = ''
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const t = e.results[k][0].transcript
        if (e.results[k].isFinal) { setTexto((x) => `${x} ${t}`.trim()); procesar(t) } else tmp += t
      }
      setParcial(tmp)
    }
    r.onend = () => { setEscuchando(false); setParcial('') }
    r.onerror = (e: any) => { setEscuchando(false); if (e?.error === 'not-allowed') toast.error('Permití el uso del micrófono en el navegador') }
    rec.current = r
    r.start()
    setEscuchando(true)
  }
  const parar = () => rec.current?.stop()
  useEffect(() => () => rec.current?.stop(), [])
  useEffect(() => { if (soportado) empezar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const [manual, setManual] = useState('')
  const aplicar = () => {
    if (!props.length) return toast.error('Todavía no hay nada para aplicar')
    parar()
    onAplicar(props.map((p) => p.mark))
    toast.success(`${props.length} marca${props.length > 1 ? 's' : ''} aplicada${props.length > 1 ? 's' : ''}. Revisá y guardá el odontograma.`)
    onCerrar()
  }

  return (
    <div className="rounded-xl border-2 border-brand-200 bg-brand-50/40 p-3 sm:p-4 space-y-3">
      <div className="flex items-center gap-3">
        <button onClick={escuchando ? parar : empezar} aria-label={escuchando ? 'Pausar dictado' : 'Dictar'}
          className={cn('w-12 h-12 flex-shrink-0 rounded-full flex items-center justify-center text-white', escuchando ? 'bg-red-600 animate-pulse' : 'bg-brand-600 hover:bg-brand-700')}>
          {escuchando ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{escuchando ? 'Escuchando… dictá pieza, prestación y cara' : 'Dictado del odontograma'}</p>
          <p className="text-xs text-gray-500">Ej: “16 caries oclusal y mesial”, “38 extracción”, “11 y 21 corona”, “36 conducto realizado”, “47 caries M O D”</p>
        </div>
        <button onClick={() => setEscribir((v) => !v)} className="p-2 text-gray-500 hover:bg-white rounded-lg" title="Escribirlo" aria-label="Escribirlo"><Keyboard className="w-5 h-5" /></button>
        <button onClick={() => { parar(); onCerrar() }} className="p-2 text-gray-500 hover:bg-white rounded-lg" aria-label="Cerrar dictado"><X className="w-5 h-5" /></button>
      </div>

      {escribir && (
        <form onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { setTexto((x) => `${x} ${manual}`.trim()); procesar(manual); setManual('') } }} className="flex gap-2">
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="16 caries oclusal, 38 extracción…" autoFocus
            className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button className="px-3 py-2 bg-gray-900 text-white text-sm rounded-lg">Agregar</button>
        </form>
      )}

      {(texto || parcial) && (
        <p className="text-sm text-gray-600 bg-white rounded-lg px-3 py-2 border border-gray-200">
          {texto} <span className="text-gray-400">{parcial}</span>
        </p>
      )}

      {props.length > 0 && (
        <ul className="bg-white rounded-lg border border-gray-200 divide-y divide-gray-100">
          {props.map((p) => (
            <li key={`${p.mark.diente}-${p.mark.cara}`} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-9 text-center font-bold text-gray-900">{p.mark.diente}</span>
              <span className={cn('w-2.5 h-2.5 rounded-full', p.mark.grupo === 'existente' ? 'bg-red-600' : 'bg-blue-600')} />
              <span className="flex-1 text-gray-800">{prestacionLabel(p.mark.tipo)}{CARA_TXT[p.mark.cara] ? ` · ${CARA_TXT[p.mark.cara]}` : ''}</span>
              <button onClick={() => setProps((x) => x.filter((y) => y !== p))} className="p-1 text-gray-400 hover:text-red-600" aria-label="Quitar"><X className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {noEnt.length > 0 && <p className="text-xs text-amber-800">No entendí: {noEnt.join(' · ')}</p>}

      <div className="flex justify-end gap-2">
        {props.length > 0 && <button onClick={() => { setProps([]); setTexto(''); setNoEnt([]) }} className="px-3 py-2 text-sm text-gray-600 hover:bg-white rounded-lg">Empezar de nuevo</button>}
        <button onClick={aplicar} disabled={!props.length} className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50">
          <Check className="w-4 h-4" /> Aplicar {props.length || ''} al odontograma
        </button>
      </div>
      {!soportado && <p className="text-xs text-gray-500">Este navegador no tiene dictado por voz: escribilo arriba o usá Chrome.</p>}
    </div>
  )
}

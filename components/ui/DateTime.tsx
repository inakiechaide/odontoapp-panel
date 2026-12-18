'use client'

// Fecha y hora en formato argentino (dd/mm/aaaa y 24 h), iguales en todos los navegadores.
// Mantienen la misma forma que un <input>: value en ISO ('2026-12-18', '14:30', '2026-12')
// y onChange recibe { target: { value } }, así reemplazan a <input type="date|time|month">.
import { useEffect, useMemo, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { DayPicker } from 'react-day-picker'
import { es } from 'date-fns/locale'
import { Calendar, Clock, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

type Ev = { target: { value: string } }
interface Props {
  value?: string | null
  onChange?: (e: Ev) => void
  className?: string
  disabled?: boolean
  min?: string
  max?: string
  step?: number
  placeholder?: string
  'aria-label'?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoToDmy = (v?: string | null) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '')
function dmyToIso(t: string): string | null {
  const m = t.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (!m) return null
  let [, d, mo, y] = m
  if (y.length === 2) y = Number(y) > 40 ? `19${y}` : `20${y}`
  const dt = new Date(Number(y), Number(mo) - 1, Number(d))
  if (dt.getMonth() !== Number(mo) - 1) return null
  return `${y}-${pad(Number(mo))}-${pad(Number(d))}`
}
// Escribe las barras solas: "18122026" → "18/12/2026"
function maskDate(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 8)
  return d.length <= 2 ? d : d.length <= 4 ? `${d.slice(0, 2)}/${d.slice(2)}` : `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}
const toDate = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T12:00:00`) : undefined)
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const base = 'w-full bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50 disabled:text-gray-400'

export function DateInput({ value, onChange, className, disabled, min, max, placeholder = 'dd/mm/aaaa', ...rest }: Props) {
  const [txt, setTxt] = useState(isoToDmy(value))
  const [open, setOpen] = useState(false)
  useEffect(() => setTxt(isoToDmy(value)), [value])
  const emit = (iso: string) => onChange?.({ target: { value: iso } })
  const commit = () => {
    if (!txt) { if (value) emit(''); return }
    const iso = dmyToIso(txt)
    if (iso) emit(iso)
    else setTxt(isoToDmy(value))
  }
  const sel = toDate(value)
  const year = new Date().getFullYear()
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className={cn('relative', className?.match(/\bw-\S+/)?.[0])}>
        <input
          value={txt} disabled={disabled} placeholder={placeholder} inputMode="numeric" aria-label={rest['aria-label']}
          onChange={(e) => {
            const t = maskDate(e.target.value)
            setTxt(t)
            const iso = t.length === 10 ? dmyToIso(t) : null
            if (iso) emit(iso)
          }}
          onBlur={commit}
          className={cn(base, 'pr-9', className?.replace(/\bw-\S+/g, ''))}
        />
        <Popover.Trigger asChild disabled={disabled}>
          <button type="button" className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700 rounded-md" aria-label="Elegir en el calendario">
            <Calendar className="w-4 h-4" />
          </button>
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-[90] bg-white rounded-xl border border-gray-200 shadow-xl p-3">
          <DayPicker
            mode="single" locale={es} weekStartsOn={1} selected={sel} defaultMonth={sel ?? new Date()}
            captionLayout="dropdown-buttons" fromYear={1920} toYear={year + 3}
            disabled={[...(min ? [{ before: toDate(min)! }] : []), ...(max ? [{ after: toDate(max)! }] : [])]}
            onSelect={(d) => { if (d) { emit(toIso(d)); setOpen(false) } }}
            classNames={{
              caption: 'flex items-center justify-between gap-2 mb-2',
              caption_label: 'hidden',
              caption_dropdowns: 'flex gap-1.5',
              dropdown: 'text-sm border border-gray-300 rounded-md py-1 pl-2 capitalize',
              dropdown_month: '', dropdown_year: '', vhidden: 'sr-only',
              nav: 'flex gap-1', nav_button: 'p-1.5 rounded-md hover:bg-gray-100 text-gray-600',
              table: 'border-collapse', head_cell: 'w-9 h-8 text-[11px] font-semibold text-gray-400 uppercase',
              cell: 'p-0', day: 'w-9 h-9 rounded-lg text-sm text-gray-800 hover:bg-gray-100',
              day_selected: '!bg-brand-600 !text-white font-semibold', day_today: 'font-bold text-brand-700',
              day_outside: 'text-gray-300', day_disabled: 'text-gray-300 hover:bg-transparent cursor-not-allowed',
            }}
            components={{ IconLeft: () => <ChevronLeft className="w-4 h-4" />, IconRight: () => <ChevronRight className="w-4 h-4" /> }}
          />
          <div className="flex justify-between pt-2 border-t border-gray-100 mt-2">
            <button type="button" onClick={() => { emit(toIso(new Date())); setOpen(false) }} className="text-sm text-brand-700 font-medium px-2 py-1 rounded hover:bg-brand-50">Hoy</button>
            {value && <button type="button" onClick={() => { emit(''); setOpen(false) }} className="text-sm text-gray-500 px-2 py-1 rounded hover:bg-gray-100">Borrar</button>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

// Hora en 24 h: se escribe ("1430" → "14:30") o se elige de la lista (cada 15 min, o según step)
export function TimeInput({ value, onChange, className, disabled, step, placeholder = 'hh:mm', ...rest }: Props) {
  const [txt, setTxt] = useState(value ?? '')
  const [open, setOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => setTxt(value ?? ''), [value])
  const emit = (v: string) => onChange?.({ target: { value: v } })
  const paso = step && step >= 300 && step <= 1800 ? step / 60 : 15
  const opciones = useMemo(() => {
    const out: string[] = []
    for (let m = 6 * 60; m <= 23 * 60; m += paso) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`)
    return out
  }, [paso])
  const parse = (t: string) => {
    const d = t.replace(/\D/g, '')
    if (!d) return ''
    const h = d.length <= 2 ? Number(d) : Number(d.slice(0, d.length - 2))
    const m = d.length <= 2 ? 0 : Number(d.slice(-2))
    if (h > 23 || m > 59) return null
    return `${pad(h)}:${pad(m)}`
  }
  useEffect(() => {
    if (!open) return
    setTimeout(() => {
      const el = listRef.current?.querySelector(`[data-v="${value}"]`) ?? listRef.current?.querySelector('[data-v="09:00"]')
      el?.scrollIntoView({ block: 'center' })
    }, 20)
  }, [open, value])
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className={cn('relative', className?.match(/\bw-\S+/)?.[0])}>
        <input
          value={txt} disabled={disabled} placeholder={placeholder} inputMode="numeric" aria-label={rest['aria-label']}
          onChange={(e) => {
            let t = e.target.value.replace(/[^\d:]/g, '').slice(0, 5)
            if (/^\d{3,4}$/.test(t)) t = `${t.slice(0, t.length - 2)}:${t.slice(-2)}`
            setTxt(t)
            if (/^\d{1,2}:\d{2}$/.test(t)) { const v = parse(t); if (v) emit(v) }
          }}
          onBlur={() => { const v = parse(txt); if (v === null) setTxt(value ?? ''); else { setTxt(v); if (v !== (value ?? '')) emit(v) } }}
          className={cn(base, 'pr-9 tabular-nums', className?.replace(/\bw-\S+/g, ''))}
        />
        <Popover.Trigger asChild disabled={disabled}>
          <button type="button" className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700 rounded-md" aria-label="Elegir hora">
            <Clock className="w-4 h-4" />
          </button>
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-[90] bg-white rounded-xl border border-gray-200 shadow-xl p-1 w-32">
          <div ref={listRef} className="max-h-60 overflow-y-auto">
            {opciones.map((o) => (
              <button key={o} data-v={o} type="button" onClick={() => { emit(o); setOpen(false) }}
                className={cn('w-full text-left px-3 py-1.5 rounded-lg text-sm tabular-nums', o === value ? 'bg-brand-600 text-white font-semibold' : 'hover:bg-gray-100 text-gray-800')}>
                {o}
              </button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export function MonthInput({ value, onChange, className, disabled }: Props) {
  const [y, m] = (value && /^\d{4}-\d{2}/.test(value) ? value : `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}`).split('-').map(Number)
  const mover = (d: number) => {
    const dt = new Date(y, m - 1 + d, 1)
    onChange?.({ target: { value: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}` } })
  }
  return (
    <div className={cn('inline-flex items-center bg-white border border-gray-300 rounded-lg', disabled && 'opacity-60', className)}>
      <button type="button" disabled={disabled} onClick={() => mover(-1)} className="p-2 text-gray-500 hover:text-gray-900" aria-label="Mes anterior"><ChevronLeft className="w-4 h-4" /></button>
      <span className="px-1 text-sm font-medium text-gray-900 min-w-[8.5rem] text-center">{MESES[m - 1]} {y}</span>
      <button type="button" disabled={disabled} onClick={() => mover(1)} className="p-2 text-gray-500 hover:text-gray-900" aria-label="Mes siguiente"><ChevronRight className="w-4 h-4" /></button>
    </div>
  )
}

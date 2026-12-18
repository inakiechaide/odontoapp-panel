'use client'

// Buscador global (Ctrl+K o "/"): pacientes con acciones directas y accesos rápidos
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { Search, User, CalendarPlus, Calendar, UserPlus, Wallet, ArrowRight, CornerDownLeft } from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'

type Item = { id: string; titulo: string; sub?: string; icon: any; run: () => void; grupo: string }

export function BuscadorGlobal() {
  const router = useRouter()
  const openModal = useUIStore((s) => s.openModal)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [debounced] = useDebounce(q, 250)
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const escribiendo = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((v) => !v) }
      else if (e.key === '/' && !escribiendo) { e.preventDefault(); setOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [open])

  const { data, isFetching } = useQuery({
    queryKey: ['buscador-global', debounced],
    queryFn: async () => (await api.get('/patients', { params: { q: debounced, limit: 6 } })).data,
    enabled: open && debounced.trim().length >= 2,
  })

  const cerrarY = (fn: () => void) => () => { setOpen(false); fn() }
  const items: Item[] = useMemo(() => {
    const out: Item[] = []
    for (const p of data?.data ?? []) {
      const pre = { id: p.id, nombre: p.nombre, apellido: p.apellido, telefonoWhatsapp: p.telefonoWhatsapp ?? null, obraSocial: p.obraSocial ?? null, alergias: p.alergias ?? [] }
      const sub = [p.dni ? `DNI ${p.dni}` : '', p.telefonoWhatsapp ?? ''].filter(Boolean).join(' · ')
      out.push({ id: `f-${p.id}`, grupo: `${p.nombre} ${p.apellido}`, titulo: 'Ver ficha', sub, icon: User, run: cerrarY(() => router.push(`/dashboard/pacientes/${p.id}`)) })
      out.push({ id: `t-${p.id}`, grupo: `${p.nombre} ${p.apellido}`, titulo: 'Dar turno', icon: CalendarPlus, run: cerrarY(() => openModal('new-appointment', { prefillPatient: pre })) })
    }
    if (debounced.trim().length < 2) {
      out.push(
        { id: 'a-np', grupo: 'Accesos rápidos', titulo: 'Nuevo paciente', icon: UserPlus, run: cerrarY(() => router.push('/dashboard/pacientes/nuevo')) },
        { id: 'a-nt', grupo: 'Accesos rápidos', titulo: 'Nuevo turno', icon: CalendarPlus, run: cerrarY(() => openModal('new-appointment', {})) },
        { id: 'a-ag', grupo: 'Accesos rápidos', titulo: 'Ir a la agenda', icon: Calendar, run: cerrarY(() => router.push('/dashboard/agenda')) },
        { id: 'a-cj', grupo: 'Accesos rápidos', titulo: 'Ir a la caja', icon: Wallet, run: cerrarY(() => router.push('/dashboard/caja')) },
      )
    }
    return out
  }, [data, debounced, router, openModal])
  useEffect(() => setIdx(0), [items.length, debounced])
  useEffect(() => { listRef.current?.querySelector(`[data-i="${idx}"]`)?.scrollIntoView({ block: 'nearest' }) }, [idx])

  const grupos = useMemo(() => {
    const g: { titulo: string; items: { it: Item; i: number }[] }[] = []
    items.forEach((it, i) => {
      const last = g[g.length - 1]
      if (last && last.titulo === it.grupo) last.items.push({ it, i })
      else g.push({ titulo: it.grupo, items: [{ it, i }] })
    })
    return g
  }, [items])

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Buscar paciente (Ctrl+K)"
        className="flex items-center gap-2 p-2 sm:pl-3 sm:pr-2 sm:py-1.5 rounded-lg text-gray-400 sm:border sm:border-gray-200 sm:bg-gray-50 hover:bg-gray-100 hover:text-gray-600 transition-colors">
        <Search className="w-5 h-5 sm:w-4 sm:h-4" />
        <span className="hidden md:inline text-sm text-gray-400 w-44 text-left">Buscar paciente…</span>
        <kbd className="hidden md:inline text-[10px] font-semibold text-gray-400 border border-gray-200 bg-white rounded px-1.5 py-0.5">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] bg-black/40 flex items-start justify-center p-3 sm:pt-[12vh]" onMouseDown={() => setOpen(false)}>
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Buscador">
            <div className="flex items-center gap-3 px-4 border-b border-gray-100">
              <Search className="w-5 h-5 text-gray-400" />
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar paciente por nombre, DNI o teléfono…"
                className="flex-1 py-4 text-base outline-none bg-transparent"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)) }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) }
                  if (e.key === 'Enter') { e.preventDefault(); items[idx]?.run() }
                  if (e.key === 'Escape') setOpen(false)
                }} />
              <kbd className="hidden sm:inline text-[10px] font-semibold text-gray-400 border border-gray-200 rounded px-1.5 py-0.5">Esc</kbd>
            </div>
            <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2">
              {debounced.trim().length >= 2 && !isFetching && !(data?.data ?? []).length && (
                <p className="px-3 py-8 text-center text-sm text-gray-400">No encontramos pacientes con “{debounced}”</p>
              )}
              {isFetching && !(data?.data ?? []).length && <p className="px-3 py-8 text-center text-sm text-gray-400">Buscando…</p>}
              {grupos.map((g) => (
                <div key={g.titulo + g.items[0].i} className="mb-1">
                  <p className="px-3 pt-2 pb-1 text-xs font-semibold text-gray-500">{g.titulo}</p>
                  {g.items.map(({ it, i }) => (
                    <button key={it.id} data-i={i} onMouseEnter={() => setIdx(i)} onClick={it.run}
                      className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left', i === idx ? 'bg-brand-50 text-brand-900' : 'text-gray-700')}>
                      <it.icon className={cn('w-4 h-4 flex-shrink-0', i === idx ? 'text-brand-600' : 'text-gray-400')} />
                      <span className="flex-1 min-w-0">
                        <span className="text-sm font-medium">{it.titulo}</span>
                        {it.sub && <span className="ml-2 text-xs text-gray-400">{it.sub}</span>}
                      </span>
                      {i === idx ? <CornerDownLeft className="w-4 h-4 text-brand-500" /> : <ArrowRight className="w-4 h-4 text-gray-200" />}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 border-t border-gray-100 text-[11px] text-gray-400">
              <span>↑ ↓ para moverte</span><span>Enter para abrir</span><span>Atajo: Ctrl+K o /</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

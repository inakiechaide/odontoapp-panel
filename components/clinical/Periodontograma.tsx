'use client'

// Periodontograma: por pieza, 3 sitios por vestibular y 3 por palatino/lingual
// (distal, medio, mesial) con profundidad de sondaje, recesión, sangrado y placa;
// además movilidad, furca y ausente. Calcula el nivel de inserción y el resumen.
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Save, History, Activity } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'

type Cara = { ps: (number | null)[]; rec: (number | null)[]; bop: boolean[]; placa: boolean[] }
type Pieza = { ausente?: boolean; movilidad?: number; furca?: number; v: Cara; l: Cara }
type Datos = { dientes: Record<string, Pieza> }

const SUP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const INF = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
const TODOS = [...SUP, ...INF]
const MOLARES = new Set([18, 17, 16, 26, 27, 28, 36, 37, 38, 46, 47, 48, 14, 24])
const caraVacia = (): Cara => ({ ps: [null, null, null], rec: [null, null, null], bop: [false, false, false], placa: [false, false, false] })
const piezaVacia = (): Pieza => ({ v: caraVacia(), l: caraVacia() })
// Orden de los sitios en pantalla: en el cuadrante derecho del paciente (1x y 4x) distal queda a la izquierda
const sitios = (d: number) => (d < 20 || (d > 40 && d < 50) ? ['Distal', 'Medio', 'Mesial'] : ['Mesial', 'Medio', 'Distal'])

export function resumenPerio(datos: Datos) {
  let sitiosTot = 0, bop = 0, placa = 0, sumaPs = 0, nPs = 0, ps4 = 0, ps6 = 0, presentes = 0, sumaNic = 0, nNic = 0
  for (const d of TODOS) {
    const p = datos.dientes[d]
    if (!p || p.ausente) continue
    presentes++
    for (const c of [p.v, p.l]) {
      for (let i = 0; i < 3; i++) {
        sitiosTot++
        if (c.bop[i]) bop++
        if (c.placa[i]) placa++
        const ps = c.ps[i]
        if (ps != null) { sumaPs += ps; nPs++; if (ps >= 4) ps4++; if (ps >= 6) ps6++ }
        if (ps != null && c.rec[i] != null) { sumaNic += ps + (c.rec[i] as number); nNic++ }
      }
    }
  }
  const pct = (n: number) => (sitiosTot ? Math.round((n / sitiosTot) * 100) : 0)
  return {
    piezas: presentes, sangrado: pct(bop), placa: pct(placa),
    psMedia: nPs ? Math.round((sumaPs / nPs) * 10) / 10 : 0, nicMedio: nNic ? Math.round((sumaNic / nNic) * 10) / 10 : 0,
    sitios4: ps4, sitios6: ps6, medidos: nPs,
  }
}

const colorPs = (n: number | null) => n == null ? 'bg-gray-50 text-gray-400' : n >= 6 ? 'bg-red-600 text-white' : n >= 4 ? 'bg-amber-400 text-gray-900' : 'bg-emerald-50 text-emerald-800'

export function Periodontograma({ patientId, puedeEditar = true }: { patientId: string; puedeEditar?: boolean }) {
  const qc = useQueryClient()
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState<Datos>({ dientes: {} })
  const [sel, setSel] = useState(16)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState('actual')

  const { data } = useQuery<{ actual: any; versiones: any[] }>({
    queryKey: ['periodontograma', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/periodontograma`)).data,
    enabled: abierto,
  })
  const { data: vieja } = useQuery<any>({
    queryKey: ['periodontograma-v', version],
    queryFn: async () => (await api.get(`/periodontograma/${version}`)).data,
    enabled: abierto && version !== 'actual',
  })
  useEffect(() => { if (data?.actual?.data && !dirty) setDatos(data.actual.data) }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const viendo: Datos = version === 'actual' ? datos : (vieja?.data ?? { dientes: {} })
  const soloLectura = version !== 'actual' || !puedeEditar
  const resumen = useMemo(() => resumenPerio(viendo), [viendo])
  const pieza = viendo.dientes[sel] ?? piezaVacia()

  function editar(f: (p: Pieza) => void) {
    if (soloLectura) return
    setDatos((prev) => {
      const p: Pieza = JSON.parse(JSON.stringify(prev.dientes[sel] ?? piezaVacia()))
      f(p)
      return { dientes: { ...prev.dientes, [sel]: p } }
    })
    setDirty(true)
  }
  const mover = (k: number) => { const i = TODOS.indexOf(sel); setSel(TODOS[(i + k + TODOS.length) % TODOS.length]) }

  async function guardar() {
    setSaving(true)
    try {
      await api.post(`/patients/${patientId}/periodontograma`, { data: datos, resumen: resumenPerio(datos) })
      setDirty(false); toast.success('Periodontograma guardado')
      qc.invalidateQueries({ queryKey: ['periodontograma', patientId] })
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo guardar') } finally { setSaving(false) }
  }

  if (!abierto) {
    return (
      <button onClick={() => setAbierto(true)} className="w-full flex items-center justify-between gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3 hover:bg-gray-50 text-left">
        <span className="flex items-center gap-2 font-semibold text-gray-900"><Activity className="w-4 h-4 text-brand-600" /> Periodontograma</span>
        <span className="text-sm text-gray-500">Abrir</span>
      </button>
    )
  }

  const fila = (dientes: number[]) => (
    <div className="grid grid-cols-8 sm:grid-cols-[repeat(16,minmax(0,1fr))] gap-1">
      {dientes.map((d) => {
        const p = viendo.dientes[d]
        const max = p && !p.ausente ? Math.max(0, ...[...p.v.ps, ...p.l.ps].map((x) => x ?? 0)) : null
        const sangra = p && !p.ausente && [...p.v.bop, ...p.l.bop].some(Boolean)
        return (
          <button key={d} onClick={() => setSel(d)} className={cn('relative rounded-md border py-1.5 text-xs font-mono font-semibold', sel === d ? 'ring-2 ring-brand-500 border-brand-500' : 'border-gray-200',
            p?.ausente ? 'bg-gray-100 text-gray-300 line-through' : max ? colorPs(max) : 'bg-white text-gray-700')}>
            {d}
            {sangra && <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-red-600" />}
          </button>
        )
      })}
    </div>
  )

  const editorCara = (lado: 'v' | 'l', titulo: string) => {
    const c = pieza[lado]
    const nombres = sitios(sel)
    return (
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{titulo}</p>
        <div className="grid grid-cols-[72px_repeat(3,minmax(0,1fr))] gap-1 items-center text-sm">
          <span />
          {nombres.map((n, i) => <span key={i} className="text-[11px] text-gray-500 text-center">{n}</span>)}
          <span className="text-xs text-gray-600">Sondaje</span>
          {[0, 1, 2].map((i) => (
            <input key={i} inputMode="numeric" disabled={soloLectura} value={c.ps[i] ?? ''} aria-label={`Sondaje ${titulo} ${nombres[i]}`}
              onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); editar((p) => { p[lado].ps[i] = v === '' ? null : Number(v) }) }}
              onFocus={(e) => e.target.select()}
              className={cn('w-full text-center rounded-md border border-gray-200 py-1.5 font-semibold', colorPs(c.ps[i]))} />
          ))}
          <span className="text-xs text-gray-600">Recesión</span>
          {[0, 1, 2].map((i) => (
            <input key={i} inputMode="numeric" disabled={soloLectura} value={c.rec[i] ?? ''} aria-label={`Recesión ${titulo} ${nombres[i]}`}
              onChange={(e) => { const v = e.target.value.replace(/[^\d-]/g, '').slice(0, 3); editar((p) => { p[lado].rec[i] = v === '' || v === '-' ? null : Number(v) }) }}
              onFocus={(e) => e.target.select()}
              className="w-full text-center rounded-md border border-gray-200 py-1.5" />
          ))}
          <span className="text-xs text-gray-600">Inserción</span>
          {[0, 1, 2].map((i) => <span key={i} className="text-center text-xs text-gray-700">{c.ps[i] != null && c.rec[i] != null ? (c.ps[i] as number) + (c.rec[i] as number) : '—'}</span>)}
          <span className="text-xs text-gray-600">Sangrado</span>
          {[0, 1, 2].map((i) => (
            <button key={i} disabled={soloLectura} onClick={() => editar((p) => { p[lado].bop[i] = !p[lado].bop[i] })} aria-pressed={c.bop[i]}
              className={cn('h-8 rounded-md border text-xs', c.bop[i] ? 'bg-red-600 border-red-600 text-white' : 'border-gray-200 text-gray-400 hover:bg-gray-50')}>{c.bop[i] ? 'Sí' : '·'}</button>
          ))}
          <span className="text-xs text-gray-600">Placa</span>
          {[0, 1, 2].map((i) => (
            <button key={i} disabled={soloLectura} onClick={() => editar((p) => { p[lado].placa[i] = !p[lado].placa[i] })} aria-pressed={c.placa[i]}
              className={cn('h-8 rounded-md border text-xs', c.placa[i] ? 'bg-sky-600 border-sky-600 text-white' : 'border-gray-200 text-gray-400 hover:bg-gray-50')}>{c.placa[i] ? 'Sí' : '·'}</button>
          ))}
        </div>
      </div>
    )
  }

  const opciones = (valor: number | undefined, max: number, set: (n: number) => void) => (
    <div className="flex gap-1">
      {Array.from({ length: max + 1 }, (_, n) => (
        <button key={n} disabled={soloLectura} onClick={() => set(n)} className={cn('w-8 h-8 rounded-md border text-sm', (valor ?? 0) === n ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}>{n === 0 ? '–' : ['', 'I', 'II', 'III'][n]}</button>
      ))}
    </div>
  )

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Activity className="w-4 h-4 text-brand-600" /> Periodontograma</h3>
        <div className="flex flex-wrap items-center gap-2">
          {!!data?.versiones?.length && (
            <span className="flex items-center gap-1.5">
              <History className="w-4 h-4 text-gray-400" />
              <select value={version} onChange={(e) => setVersion(e.target.value)} className="text-sm border border-gray-300 rounded-lg px-2.5 py-1.5" aria-label="Versión">
                <option value="actual">{dirty ? 'Actual (sin guardar)' : 'Actual'}</option>
                {data.versiones.map((v) => <option key={v.id} value={v.id}>{formatDateTime(v.createdAt)}{v.createdByNombre ? ` · ${v.createdByNombre}` : ''}</option>)}
              </select>
            </span>
          )}
          {version === 'actual' && puedeEditar && (
            <button onClick={guardar} disabled={saving || !dirty} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar'}
            </button>
          )}
          <button onClick={() => setAbierto(false)} className="px-3 py-1.5 border border-gray-300 text-sm rounded-lg hover:bg-gray-50">Cerrar</button>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
        {[
          ['Sangrado', `${resumen.sangrado}%`, resumen.sangrado > 25 ? 'text-red-700' : 'text-gray-900'],
          ['Placa', `${resumen.placa}%`, resumen.placa > 30 ? 'text-amber-700' : 'text-gray-900'],
          ['Sondaje medio', `${resumen.psMedia} mm`, 'text-gray-900'],
          ['Inserción media', resumen.nicMedio ? `${resumen.nicMedio} mm` : '—', 'text-gray-900'],
          ['Sitios ≥ 4 mm', String(resumen.sitios4), resumen.sitios4 ? 'text-amber-700' : 'text-gray-900'],
          ['Sitios ≥ 6 mm', String(resumen.sitios6), resumen.sitios6 ? 'text-red-700' : 'text-gray-900'],
        ].map(([l, v, c]) => (
          <div key={l} className="rounded-lg bg-gray-50 px-2 py-2">
            <p className="text-[11px] text-gray-500">{l}</p>
            <p className={cn('text-lg font-semibold', c)}>{v}</p>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        {fila(SUP)}
        {fila(INF)}
        <p className="text-xs text-gray-500">Tocá una pieza para cargarla. Colores por la bolsa más profunda: verde hasta 3 mm, amarillo 4–5, rojo 6 o más. Punto rojo: sangra.</p>
      </div>

      <div className="rounded-xl border border-gray-200 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => mover(-1)} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50" aria-label="Pieza anterior"><ChevronLeft className="w-4 h-4" /></button>
          <div className="text-center">
            <p className="text-lg font-bold font-mono text-gray-900">Pieza {sel}</p>
            <label className="text-xs text-gray-600 flex items-center gap-1.5 justify-center">
              <input type="checkbox" disabled={soloLectura} checked={!!pieza.ausente} onChange={(e) => editar((p) => { p.ausente = e.target.checked })} /> Ausente
            </label>
          </div>
          <button onClick={() => mover(1)} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50" aria-label="Pieza siguiente"><ChevronRight className="w-4 h-4" /></button>
        </div>
        {!pieza.ausente && (
          <>
            <div className="grid md:grid-cols-2 gap-4">
              {editorCara('v', 'Vestibular')}
              {editorCara('l', sel < 30 ? 'Palatino' : 'Lingual')}
            </div>
            <div className="flex flex-wrap gap-6">
              <div><p className="text-xs text-gray-600 mb-1">Movilidad</p>{opciones(pieza.movilidad, 3, (n) => editar((p) => { p.movilidad = n }))}</div>
              {MOLARES.has(sel) && <div><p className="text-xs text-gray-600 mb-1">Furca</p>{opciones(pieza.furca, 3, (n) => editar((p) => { p.furca = n }))}</div>}
            </div>
          </>
        )}
        {soloLectura && version !== 'actual' && <p className="text-xs text-gray-500">Versión anterior, solo lectura.</p>}
      </div>
    </div>
  )
}

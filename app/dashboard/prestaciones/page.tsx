'use client'
import { EmptyState } from '@/components/ui/EmptyState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

// Catálogo de prestaciones: nombre, precio, duración y código. Los precios son
// sugeridos: en presupuestos y cobros se pueden cambiar para cada paciente.
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardList, Plus, Search, Pencil, Trash2, RotateCcw, X, Percent } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, money } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'

interface Prestacion {
  id: string
  nombre: string
  codigoNomenclador: string | null
  descripcion: string | null
  precioArs: string | null
  duracionMin: number | null
  requiereMultipleSesiones: boolean
  requiereConsentimiento?: boolean
  plantillaEvolucion?: string | null
  activo: boolean
}

type Form = { nombre: string; precioArs: string; duracionMin: string; codigoNomenclador: string; descripcion: string; requiereMultipleSesiones: boolean; requiereConsentimiento: boolean; plantillaEvolucion: string }
const vacio: Form = { nombre: '', precioArs: '', duracionMin: '30', codigoNomenclador: '', descripcion: '', requiereMultipleSesiones: false, requiereConsentimiento: false, plantillaEvolucion: '' }

export default function PrestacionesPage() {
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const puedeEditar = user?.role === 'ADMIN' || user?.role === 'DENTIST'
  const [q, setQ] = useState('')
  const [verInactivas, setVerInactivas] = useState(false)
  const [editando, setEditando] = useState<Prestacion | 'nueva' | null>(null)
  const [f, setF] = useState<Form>(vacio)
  const [saving, setSaving] = useState(false)
  const [ajuste, setAjuste] = useState(false)
  const [pct, setPct] = useState('')
  const [redondeo, setRedondeo] = useState('100')

  const { data, isLoading } = useQuery<Prestacion[]>({
    queryKey: ['treatments-admin'],
    queryFn: async () => (await api.get('/treatments/catalog')).data,
  })

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (data ?? [])
      .filter((p) => verInactivas || p.activo)
      .filter((p) => !t || p.nombre.toLowerCase().includes(t) || (p.codigoNomenclador ?? '').toLowerCase().includes(t))
  }, [data, q, verInactivas])
  const inactivas = (data ?? []).filter((p) => !p.activo).length

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['treatments-admin'] })
    qc.invalidateQueries({ queryKey: ['treatments-catalog'] })
    qc.invalidateQueries({ queryKey: ['insurance-treatments'] })
  }

  function abrir(p: Prestacion | 'nueva') {
    setEditando(p)
    setF(p === 'nueva' ? vacio : {
      nombre: p.nombre,
      precioArs: p.precioArs != null ? String(Number(p.precioArs)) : '',
      duracionMin: p.duracionMin != null ? String(p.duracionMin) : '',
      codigoNomenclador: p.codigoNomenclador ?? '',
      descripcion: p.descripcion ?? '',
      requiereMultipleSesiones: p.requiereMultipleSesiones,
      requiereConsentimiento: !!p.requiereConsentimiento,
      plantillaEvolucion: p.plantillaEvolucion ?? '',
    })
  }

  async function guardar() {
    if (f.nombre.trim().length < 2) return toast.error('Poné el nombre de la prestación')
    setSaving(true)
    try {
      if (editando === 'nueva') await api.post('/treatments/catalog', f)
      else if (editando) await api.put(`/treatments/catalog/${editando.id}`, f)
      toast.success('Prestación guardada')
      setEditando(null)
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  async function borrar(p: Prestacion) {
    if (!(await confirmar({ titulo: `Quitar "${p.nombre}" del catálogo`, mensaje: 'Si ya se usó en pacientes u obras sociales, queda desactivada (no se borra el historial).', aceptar: 'Quitar', peligro: true }))) return
    try {
      const r = await api.delete(`/treatments/catalog/${p.id}`)
      toast.success(r.data?.desactivada ? 'Prestación desactivada (tenía historial)' : 'Prestación eliminada')
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo quitar')
    }
  }

  async function reactivar(p: Prestacion) {
    try {
      await api.put(`/treatments/catalog/${p.id}`, { activo: true })
      toast.success('Prestación reactivada')
      refrescar()
    } catch {
      toast.error('No se pudo reactivar')
    }
  }

  // Actualización masiva de precios (por inflación) con redondeo
  async function aplicarAjuste() {
    const porc = Number(pct.replace(',', '.'))
    if (!isFinite(porc) || porc === 0) return toast.error('Ingresá un porcentaje, por ejemplo 10')
    const r = Number(redondeo) || 1
    const conPrecio = (data ?? []).filter((p) => p.activo && p.precioArs != null && Number(p.precioArs) > 0)
    if (!conPrecio.length) return toast.error('No hay prestaciones con precio')
    if (!(await confirmar({ titulo: `${porc > 0 ? 'Aumentar' : 'Bajar'} ${Math.abs(porc)}% los precios`, mensaje: `Se actualizan ${conPrecio.length} prestaciones, redondeando a $${r}.`, aceptar: 'Actualizar precios' }))) return
    setSaving(true)
    let ok = 0
    for (const p of conPrecio) {
      const nuevo = Math.round((Number(p.precioArs) * (1 + porc / 100)) / r) * r
      try { await api.put(`/treatments/catalog/${p.id}`, { precioArs: nuevo }); ok++ } catch { /* sigue */ }
    }
    setSaving(false)
    setAjuste(false)
    setPct('')
    toast.success(`Precios actualizados: ${ok} de ${conPrecio.length}`)
    refrescar()
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Prestaciones y precios</h1>
          <p className="text-sm text-gray-500 mt-0.5">Precios sugeridos: en cada presupuesto o cobro se pueden cambiar para ese paciente.</p>
        </div>
        {puedeEditar && (
          <div className="flex gap-2">
            <button onClick={() => setAjuste((v) => !v)} className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 whitespace-nowrap">
              <Percent className="w-4 h-4" /> Actualizar precios
            </button>
            <button onClick={() => abrir('nueva')} className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700 whitespace-nowrap">
              <Plus className="w-4 h-4" /> Nueva prestación
            </button>
          </div>
        )}
      </div>

      {ajuste && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Porcentaje</label>
            <input value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" placeholder="Ej: 10" className={cn(input, 'w-28')} />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Redondear a</label>
            <select value={redondeo} onChange={(e) => setRedondeo(e.target.value)} className={cn(input, 'w-32')}>
              {['1', '10', '100', '500', '1000'].map((r) => <option key={r} value={r}>$ {Number(r).toLocaleString('es-AR')}</option>)}
            </select>
          </div>
          <button onClick={aplicarAjuste} disabled={saving} className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm disabled:opacity-60">Aplicar a todas</button>
          <p className="text-xs text-gray-400 w-full">No cambia presupuestos ya hechos ni cobros registrados.</p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código…" className={cn(input, 'pl-10')} />
        </div>
        {inactivas > 0 && (
          <label className="flex items-center gap-2 text-sm text-gray-600 whitespace-nowrap">
            <input type="checkbox" checked={verInactivas} onChange={(e) => setVerInactivas(e.target.checked)} className="rounded" />
            Ver desactivadas ({inactivas})
          </label>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
        {isLoading ? (
          <SkeletonRows rows={6} />
        ) : lista.length === 0 ? (
          (q ? <EmptyState titulo={`Sin resultados para "${q}"`} texto="Probá con otra palabra o con el código del nomenclador." /> : <EmptyState icon={ClipboardList} titulo="Todavía no cargaste prestaciones" texto="Cargá las prestaciones que hacés con su precio: se usan en presupuestos, plan de tratamiento y cobros." accion={<button onClick={() => abrir('nueva')} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">Nueva prestación</button>} />)
        ) : lista.map((p) => (
          <div key={p.id} className={cn('flex items-center gap-3 px-4 py-3', !p.activo && 'opacity-50')}>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{p.nombre}{!p.activo && <span className="ml-1 text-xs text-gray-500">(desactivada)</span>}</p>
              <p className="text-xs text-gray-400 truncate">
                {[p.codigoNomenclador ? `Cód. ${p.codigoNomenclador}` : null, p.duracionMin ? `${p.duracionMin} min` : null, p.requiereMultipleSesiones ? 'Varias sesiones' : null, p.requiereConsentimiento ? 'Con consentimiento' : null].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
            <p className={cn('text-sm font-semibold whitespace-nowrap', p.precioArs ? 'text-gray-900' : 'text-gray-400')}>
              {p.precioArs != null && Number(p.precioArs) > 0 ? money(p.precioArs) : 'Sin precio'}
            </p>
            {puedeEditar && (
              <div className="flex items-center">
                {p.activo ? (
                  <>
                    <button onClick={() => abrir(p)} className="p-1.5 text-gray-400 hover:text-gray-700" title="Editar"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => borrar(p)} className="p-1.5 text-gray-400 hover:text-red-600" title="Quitar"><Trash2 className="w-4 h-4" /></button>
                  </>
                ) : (
                  <button onClick={() => reactivar(p)} className="p-1.5 text-gray-400 hover:text-gray-700" title="Reactivar"><RotateCcw className="w-4 h-4" /></button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={() => setEditando(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">{editando === 'nueva' ? 'Nueva prestación' : 'Editar prestación'}</h2>
              <button onClick={() => setEditando(null)} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Nombre *</label>
                <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} className={input} placeholder="Ej: Restauración con resina" autoFocus />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Precio sugerido $</label>
                  <input value={f.precioArs} onChange={(e) => setF({ ...f, precioArs: e.target.value })} inputMode="decimal" className={input} placeholder="0" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Duración (min)</label>
                  <input value={f.duracionMin} onChange={(e) => setF({ ...f, duracionMin: e.target.value.replace(/\D/g, '') })} inputMode="numeric" className={input} placeholder="30" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Código de nomenclador</label>
                <input value={f.codigoNomenclador} onChange={(e) => setF({ ...f, codigoNomenclador: e.target.value })} className={input} placeholder="Ej: 02.01" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Descripción</label>
                <textarea value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} rows={2} className={cn(input, 'resize-none')} />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={f.requiereMultipleSesiones} onChange={(e) => setF({ ...f, requiereMultipleSesiones: e.target.checked })} className="rounded" />
                Requiere varias sesiones
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={f.requiereConsentimiento} onChange={(e) => setF({ ...f, requiereConsentimiento: e.target.checked })} className="rounded" />
                Requiere consentimiento firmado
              </label>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Plantilla de evolución <span className="font-normal">(se ofrece al tildarla en la atención)</span></label>
                <textarea value={f.plantillaEvolucion} onChange={(e) => setF({ ...f, plantillaEvolucion: e.target.value })} rows={3} className={cn(input, 'resize-none')}
                  placeholder="Ej: Anestesia infiltrativa. Aislamiento relativo. Remoción de caries. Restauración con resina compuesta A2. Control de oclusión." />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-200">
              <button onClick={() => setEditando(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
              <button onClick={guardar} disabled={saving} className="px-5 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-60">
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

'use client'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

// Plan de tratamiento único: lo marcado "a realizar" en el odontograma + lo agregado a mano.
// También muestra los tratamientos cargados antes (quedaron como ítems del plan).
import { useMemo, useState } from 'react'
import { Plus, Check, FileText, Ban, PenLine, ShieldCheck, Clock, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDate, money } from '@/lib/utils'
import { useTreatmentsCatalog } from '@/hooks/useCatalog'
import { usePlan, useRefreshPatient, type PlanItem } from '@/hooks/useClinical'
import { BudgetEditor, type BudgetItemDraft } from '@/components/patients/CuentaTab'
import { ConsentModal } from './Documents'

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDIENTE: { label: 'Pendiente', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  EN_CURSO: { label: 'En curso', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  PAUSADO: { label: 'Pausado', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
  COMPLETADO: { label: 'Realizado', cls: 'bg-green-50 text-green-700 border-green-200' },
  CANCELADO: { label: 'Cancelado', cls: 'bg-gray-100 text-gray-500 border-gray-200' },
}

export const piezasDe = (i: Pick<PlanItem, 'dientesAfectados' | 'cara'>) =>
  i.dientesAfectados?.length ? `${i.dientesAfectados.join(', ')}${i.cara && i.cara !== 'TODO' ? ` · ${i.cara}` : ''}` : ''

export function PlanTratamiento({ patient, modo = 'ficha', hoy, onToggleHoy, puedeEditar = true }: {
  patient: any
  modo?: 'ficha' | 'atencion'
  hoy?: Set<string>
  onToggleHoy?: (item: PlanItem) => void
  puedeEditar?: boolean
}) {
  const patientId: string = patient.id
  const { data: items, isLoading } = usePlan(patientId)
  const refresh = useRefreshPatient(patientId)
  const { data: catalogo } = useTreatmentsCatalog()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [budget, setBudget] = useState<BudgetItemDraft[] | null>(null)
  const [consent, setConsent] = useState<PlanItem | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [verHechos, setVerHechos] = useState(modo === 'ficha')
  const [verAnulados, setVerAnulados] = useState(false)
  const [form, setForm] = useState({ treatmentId: '', descripcion: '', dientes: '', precio: '' })

  const abiertos = useMemo(() => (items ?? []).filter((i) => i.abierto), [items])
  const hechos = useMemo(() => (items ?? []).filter((i) => !i.anulado && i.status === 'COMPLETADO')
    .sort((a, b) => (b.completadoAt ?? b.updatedAt).localeCompare(a.completadoAt ?? a.updatedAt)), [items])
  const anulados = useMemo(() => (items ?? []).filter((i) => i.anulado || i.status === 'CANCELADO'), [items])
  const totalPendiente = abiertos.reduce((a, i) => a + (i.precio ?? 0), 0)

  async function agregar() {
    if (!form.treatmentId && !form.descripcion.trim()) return toast.error('Elegí la prestación o escribila')
    try {
      await api.post(`/patients/${patientId}/plan`, {
        treatmentId: form.treatmentId || undefined,
        descripcion: form.treatmentId ? undefined : form.descripcion,
        dientes: form.dientes, precio: form.precio || undefined,
      })
      setForm({ treatmentId: '', descripcion: '', dientes: '', precio: '' })
      setNuevo(false)
      refresh('patient-plan')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo agregar')
    }
  }

  async function hecho(i: PlanItem) {
    if (i.requiereConsentimiento && i.consentimiento?.estado !== 'FIRMADO' &&
      !(await confirmar({ titulo: 'Falta el consentimiento firmado', mensaje: `${i.nombre} requiere consentimiento y todavía no está firmado. ¿Marcarla como hecha igual?`, aceptar: 'Marcar igual', peligro: true }))) return
    try {
      await api.post(`/plan/${i.id}/complete`, {})
      toast.success((i.sesionesTotal ?? 1) > (i.sesionesCompletadas ?? 0) + 1 ? 'Sesión registrada' : 'Marcado como realizado')
      refresh('patient-plan', 'odontogram', 'odontogram-history')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo marcar')
    }
  }

  async function anular(i: PlanItem) {
    const motivo = await pedirTexto({ titulo: `Quitar "${i.nombre}" del plan`, etiqueta: 'Motivo (queda registrado)', placeholder: 'Ej: el paciente prefiere otra opción', obligatorio: true, aceptar: 'Quitar', peligro: true })
    if (!motivo?.trim()) return
    try {
      await api.post(`/plan/${i.id}/anular`, { motivo })
      refresh('patient-plan')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo quitar')
    }
  }

  async function cambiarPrecio(i: PlanItem) {
    const v = await pedirTexto({ titulo: `Precio de "${i.nombre}"`, etiqueta: 'Precio', tipo: 'importe', valor: i.precio != null ? String(i.precio) : '' })
    if (v === null) return
    try {
      await api.put(`/plan/${i.id}`, { precio: v })
      refresh('patient-plan')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo cambiar el precio')
    }
  }

  function presupuestar() {
    const elegidos = abiertos.filter((i) => sel.has(i.id))
    const base = elegidos.length ? elegidos : abiertos.filter((i) => !i.presupuestos.some((b) => b.estado !== 'RECHAZADO'))
    if (!base.length) return toast.error('No hay tratamientos pendientes para presupuestar')
    setBudget(base.map((i) => ({
      treatmentId: i.treatmentId, planItemId: i.id, descripcion: i.nombre,
      dientes: (i.dientesAfectados ?? []).join(', '), cantidad: 1,
      precioUnitario: i.precio != null ? String(i.precio) : '',
    })))
  }

  const toggleSel = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const input = 'px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  const fila = (i: PlanItem) => {
    const marcadoHoy = hoy?.has(i.id)
    const consentOk = i.consentimiento?.estado === 'FIRMADO'
    return (
      <li key={i.id} className={cn('flex items-start gap-3 px-3 sm:px-4 py-3', marcadoHoy && 'bg-green-50/70')}>
        {modo === 'atencion' ? (
          <button onClick={() => onToggleHoy?.(i)} aria-pressed={marcadoHoy} aria-label={`Hecho hoy: ${i.nombre}`}
            className={cn('mt-0.5 w-9 h-9 flex-shrink-0 rounded-xl border-2 flex items-center justify-center transition-colors',
              marcadoHoy ? 'bg-green-600 border-green-600 text-white' : 'border-gray-300 text-transparent hover:border-green-500')}>
            <Check className="w-5 h-5" />
          </button>
        ) : puedeEditar ? (
          <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggleSel(i.id)} className="mt-1.5 w-4 h-4 rounded" aria-label={`Seleccionar ${i.nombre}`} />
        ) : null}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="font-medium text-gray-900 text-sm">{i.nombre}</p>
            {piezasDe(i) && <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">{piezasDe(i)}</span>}
            {modo === 'ficha' && !i.presupuestos.some((b) => b.estado !== 'RECHAZADO') && i.status === 'PENDIENTE' && <span className="text-[11px] px-1.5 py-0.5 rounded-full border border-gray-200 text-gray-500">sin presupuestar</span>}
            {i.status !== 'PENDIENTE' && <span className={cn('text-[11px] px-1.5 py-0.5 rounded-full border', STATUS[i.status]?.cls)}>{STATUS[i.status]?.label}</span>}
            {(i.sesionesTotal ?? 1) > 1 && <span className="text-[11px] text-gray-500">sesión {i.sesionesCompletadas}/{i.sesionesTotal}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
            {puedeEditar && modo === 'ficha'
              ? <button onClick={() => cambiarPrecio(i)} className="hover:text-brand-700 underline-offset-2 hover:underline">{i.precio != null ? money(i.precio) : 'sin precio'}</button>
              : <span>{i.precio != null ? money(i.precio) : ''}</span>}
            {i.presupuestos.map((b) => (
              <a key={b.id} href="#presupuestos-y-pagos" className={cn('hover:underline', b.estado === 'ACEPTADO' ? 'text-green-700' : 'text-gray-500')}>
                Presup. N° {b.numero} {b.estado === 'ACEPTADO' ? '✓ aceptado' : b.estado === 'RECHAZADO' ? '(rechazado)' : '(pendiente)'}
              </a>
            ))}
            {i.requiereConsentimiento && (
              consentOk
                ? <span className="flex items-center gap-1 text-green-700"><ShieldCheck className="w-3.5 h-3.5" /> Consentimiento firmado</span>
                : i.consentimiento?.estado === 'PENDIENTE'
                  ? <button onClick={() => setConsent(i)} className="flex items-center gap-1 text-amber-700 hover:underline"><Clock className="w-3.5 h-3.5" /> Consentimiento enviado, sin firmar</button>
                  : <button onClick={() => setConsent(i)} className="flex items-center gap-1 text-red-700 font-medium hover:underline"><PenLine className="w-3.5 h-3.5" /> Falta consentimiento</button>
            )}
            {i.origen === 'ODONTOGRAMA' && <span className="text-blue-600">del odontograma</span>}
          </div>
          {i.notasClinicas && <p className="text-xs text-gray-600 mt-1 whitespace-pre-wrap">{i.notasClinicas}</p>}
        </div>
        {puedeEditar && modo === 'ficha' && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {!i.requiereConsentimiento && (
              <button onClick={() => setConsent(i)} className="p-2 text-gray-400 hover:text-brand-700 hover:bg-brand-50 rounded-lg" title="Consentimiento" aria-label="Consentimiento">
                <PenLine className="w-4 h-4" />
              </button>
            )}
            <button onClick={() => hecho(i)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-green-700 border border-green-200 rounded-lg hover:bg-green-50">
              <Check className="w-3.5 h-3.5" /> Hecho
            </button>
            <button onClick={() => anular(i)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Quitar del plan" aria-label="Quitar del plan">
              <Ban className="w-4 h-4" />
            </button>
          </div>
        )}
        {modo === 'atencion' && i.requiereConsentimiento && !consentOk && (
          <button onClick={() => setConsent(i)} className="flex-shrink-0 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50">Firmar</button>
        )}
      </li>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-100">
        <div>
          <h3 className="font-semibold text-gray-900">Plan de tratamiento</h3>
          <p className="text-xs text-gray-500">
            {abiertos.length ? `${abiertos.length} pendiente${abiertos.length > 1 ? 's' : ''}${totalPendiente ? ` · ${money(totalPendiente)}` : ''}` : 'Nada pendiente'}
            {modo === 'atencion' && ' · tocá ✓ en lo que hiciste hoy'}
          </p>
        </div>
        {puedeEditar && (
          <div className="flex gap-2">
            {modo === 'ficha' && (
              <button onClick={presupuestar} className="flex items-center gap-1.5 px-3 py-2 border border-brand-200 text-brand-700 text-sm rounded-lg hover:bg-brand-50">
                <FileText className="w-4 h-4" /> Presupuestar{sel.size ? ` (${sel.size})` : ''}
              </button>
            )}
            <button onClick={() => setNuevo((v) => !v)} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
              <Plus className="w-4 h-4" /> Agregar
            </button>
          </div>
        )}
      </div>

      {nuevo && (
        <div className="p-4 border-b border-gray-100 bg-gray-50 grid grid-cols-1 sm:grid-cols-[1fr_120px_120px_auto] gap-2">
          <div className="flex flex-col gap-1.5">
            <select value={form.treatmentId} onChange={(e) => {
              const t = catalogo?.find((c) => c.id === e.target.value)
              setForm((f) => ({ ...f, treatmentId: e.target.value, precio: t?.precioArs != null ? String(Number(t.precioArs)) : f.precio }))
            }} className={input} aria-label="Prestación">
              <option value="">Otra (escribirla)…</option>
              {(catalogo ?? []).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            {!form.treatmentId && <input value={form.descripcion} onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))} placeholder="Descripción" className={input} />}
          </div>
          <input value={form.dientes} onChange={(e) => setForm((f) => ({ ...f, dientes: e.target.value }))} placeholder="Piezas (16, 26)" className={input} inputMode="numeric" />
          <input value={form.precio} onChange={(e) => setForm((f) => ({ ...f, precio: e.target.value }))} placeholder="Precio" className={input} inputMode="decimal" />
          <button onClick={agregar} className="px-4 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 self-start">Agregar</button>
        </div>
      )}

      {isLoading ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          {abiertos.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-gray-400">
              Marcá en azul en el odontograma lo que hay que hacer, o agregalo con “Agregar”.
            </p>
          )}
          <ul className="divide-y divide-gray-100">{abiertos.map(fila)}</ul>

          {hechos.length > 0 && (
            <div className="border-t border-gray-100">
              <button onClick={() => setVerHechos((v) => !v)} className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50">
                <span>Realizados ({hechos.length})</span>
                <ChevronDown className={cn('w-4 h-4 transition-transform', verHechos && 'rotate-180')} />
              </button>
              {verHechos && (
                <ul className="divide-y divide-gray-50 pb-1">
                  {hechos.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                      <span className="text-gray-800">{i.nombre}</span>
                      {piezasDe(i) && <span className="text-xs text-gray-500">{piezasDe(i)}</span>}
                      {i.notasClinicas && <span className="text-xs text-gray-500 whitespace-pre-wrap">— {i.notasClinicas}</span>}
                      <span className="ml-auto text-xs text-gray-400">{i.completadoAt ? formatDate(i.completadoAt) : formatDate(i.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {anulados.length > 0 && modo === 'ficha' && (
            <div className="border-t border-gray-100">
              <button onClick={() => setVerAnulados((v) => !v)} className="w-full text-left px-4 py-2 text-xs text-gray-400 hover:bg-gray-50">
                {verAnulados ? 'Ocultar' : 'Ver'} quitados / cancelados ({anulados.length})
              </button>
              {verAnulados && (
                <ul className="pb-2">
                  {anulados.map((i) => (
                    <li key={i.id} className="px-4 py-1.5 text-xs text-gray-400 line-through decoration-gray-300">
                      {i.nombre} {piezasDe(i)} <span className="no-underline">— {i.anuladoMotivo ?? 'cancelado'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {budget && <BudgetEditor patientId={patientId} initialItems={budget} onClose={() => { setBudget(null); setSel(new Set()); refresh('patient-plan', 'patient-budgets') }} />}
      {consent && (
        <ConsentModal patient={patient} planItemId={consent.id} prestacion={consent.nombre} treatmentId={consent.treatmentId}
          onClose={() => { setConsent(null); refresh('patient-plan', 'patient-consents') }} />
      )}
    </div>
  )
}

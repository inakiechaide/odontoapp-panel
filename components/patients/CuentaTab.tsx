'use client'
import { DateInput } from '@/components/ui/DateTime'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

// Presupuestos y cuenta corriente del paciente
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Printer, Trash2, Check, X, Ban, Pencil, Wallet, FileText, RotateCcw, Send } from 'lucide-react'
import { usePatient } from '@/hooks/useData'
import { toast } from 'sonner'
import api from '@/lib/api'
import { abrirWhatsApp, cn, formatDate, formatDateTime, money, MEDIOS_PAGO, TIPOS_MOVIMIENTO, waLink } from '@/lib/utils'
import { useTreatmentsCatalog } from '@/hooks/useCatalog'

export interface BudgetItemDraft {
  treatmentId?: string | null
  planItemId?: string | null
  descripcion: string
  dientes: string // "11, 21"
  cantidad: number
  precioUnitario: string
}

interface Budget {
  id: string
  numero: number
  estado: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'
  cuotas: number
  notas: string | null
  total: string
  validoHasta: string | null
  aceptadoAt: string | null
  condiciones?: string | null
  formaPago?: string | null
  descuento?: string | null
  aceptadoPor?: string | null
  aceptadoCanal?: string | null
  createdAt: string
  items: { id: string; treatmentId: string | null; planItemId?: string | null; descripcion: string; dientes: number[]; cantidad: number; precioUnitario: string; subtotal: string }[]
}

interface Movement {
  id: string
  tipo: string
  monto: string
  medio: string | null
  concepto: string | null
  fecha: string
  anulado: boolean
  anuladoMotivo: string | null
  budgetId: string | null
  appointmentId: string | null
}

const ESTADO_COLORS: Record<string, string> = {
  PENDIENTE: 'bg-amber-50 text-amber-800 border-amber-200',
  ACEPTADO: 'bg-green-50 text-green-800 border-green-200',
  RECHAZADO: 'bg-gray-100 text-gray-600 border-gray-200',
}
const ESTADO_LABEL: Record<string, string> = { PENDIENTE: 'Pendiente', ACEPTADO: 'Aceptado', RECHAZADO: 'Rechazado' }

const emptyItem = (): BudgetItemDraft => ({ descripcion: '', dientes: '', cantidad: 1, precioUnitario: '' })
const n = (v: string | number) => Number(String(v ?? '').replace(',', '.')) || 0

export function BudgetEditor({
  patientId, budget, initialItems, onClose,
}: {
  patientId: string
  budget?: Budget | null
  initialItems?: BudgetItemDraft[]
  onClose: () => void
}) {
  const qc = useQueryClient()
  const { data: catalogo } = useTreatmentsCatalog()
  const [items, setItems] = useState<BudgetItemDraft[]>(() =>
    budget
      ? budget.items.map((i) => ({
          treatmentId: i.treatmentId, planItemId: i.planItemId ?? null, descripcion: i.descripcion, dientes: (i.dientes ?? []).join(', '),
          cantidad: i.cantidad, precioUnitario: String(Number(i.precioUnitario)),
        }))
      : initialItems?.length ? initialItems : [emptyItem()],
  )
  const [cuotas, setCuotas] = useState(budget?.cuotas ?? 1)
  const [validoHasta, setValidoHasta] = useState(budget?.validoHasta?.slice(0, 10) ?? '')
  const [notas, setNotas] = useState(budget?.notas ?? '')
  const [condiciones, setCondiciones] = useState(budget?.condiciones ?? 'Los valores pueden actualizarse si el presupuesto vence. Los tratamientos de varias sesiones se abonan según el avance. Ante cambios en el diagnóstico durante el tratamiento, se informará antes de continuar.')
  const [formaPago, setFormaPago] = useState(budget?.formaPago ?? '')
  const [descuento, setDescuento] = useState(budget?.descuento ? String(Number(budget.descuento)) : '')
  const [saving, setSaving] = useState(false)

  const subtotalItems = items.reduce((a, i) => a + n(i.precioUnitario) * (i.cantidad || 1), 0)
  const total = Math.max(0, subtotalItems - (n(descuento) || 0))
  const setItem = (idx: number, patch: Partial<BudgetItemDraft>) => setItems((p) => p.map((it, i) => (i === idx ? { ...it, ...patch } : it)))

  function elegirDesc(idx: number, desc: string) {
    const t = catalogo?.find((c) => c.nombre.toLowerCase() === desc.trim().toLowerCase())
    setItem(idx, {
      descripcion: desc,
      treatmentId: t?.id ?? null,
      // Toma el precio del catálogo si estaba vacío o venía de otra prestación del catálogo; después se puede cambiar
      ...(t && t.precioArs != null && (!items[idx].precioUnitario || (items[idx].treatmentId && items[idx].treatmentId !== t.id))
        ? { precioUnitario: String(Number(t.precioArs)) } : {}),
    })
  }

  async function guardar() {
    const payload = {
      cuotas,
      validoHasta: validoHasta || null,
      notas,
      condiciones,
      formaPago,
      descuento: n(descuento) || 0,
      items: items.filter((i) => i.descripcion.trim()).map((i) => ({
        treatmentId: i.treatmentId || null,
        planItemId: i.planItemId || null,
        descripcion: i.descripcion.trim(),
        dientes: i.dientes.split(/[,\s]+/).map((x) => parseInt(x)).filter((x) => Number.isInteger(x) && x > 0),
        cantidad: i.cantidad || 1,
        precioUnitario: n(i.precioUnitario),
      })),
    }
    if (!payload.items.length) return toast.error('Agregá al menos un ítem')
    setSaving(true)
    try {
      if (budget) await api.put(`/budgets/${budget.id}`, payload)
      else await api.post(`/patients/${patientId}/budgets`, payload)
      toast.success('Presupuesto guardado')
      qc.invalidateQueries({ queryKey: ['patient-budgets', patientId] })
      qc.invalidateQueries({ queryKey: ['patient-plan', patientId] })
      onClose()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{budget ? `Presupuesto N° ${budget.numero}` : 'Nuevo presupuesto'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5 text-gray-500" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <datalist id="catalogo-tratamientos">
            {catalogo?.map((t) => <option key={t.id} value={t.nombre} />)}
          </datalist>
          <div className="hidden sm:grid grid-cols-12 gap-2 text-xs font-medium text-gray-500 px-1">
            <span className="col-span-5">Prestación</span><span className="col-span-2">Piezas</span>
            <span className="col-span-1">Cant.</span><span className="col-span-2">Precio unit.</span><span className="col-span-2 text-right">Subtotal</span>
          </div>
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input list="catalogo-tratamientos" value={it.descripcion} onChange={(e) => elegirDesc(idx, e.target.value)}
                placeholder="Ej: Restauración simple" className={cn(input, 'col-span-12 sm:col-span-5')} />
              <input value={it.dientes} onChange={(e) => setItem(idx, { dientes: e.target.value })} placeholder="11, 21" className={cn(input, 'col-span-4 sm:col-span-2')} />
              <input type="number" min={1} value={it.cantidad} onChange={(e) => setItem(idx, { cantidad: Math.max(1, parseInt(e.target.value) || 1) })} className={cn(input, 'col-span-2 sm:col-span-1')} />
              <input value={it.precioUnitario} onChange={(e) => setItem(idx, { precioUnitario: e.target.value })} inputMode="decimal" placeholder="$" className={cn(input, 'col-span-3 sm:col-span-2')} />
              <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1">
                <span className="text-sm text-gray-700">{money(n(it.precioUnitario) * (it.cantidad || 1))}</span>
                <button onClick={() => setItems((p) => p.length > 1 ? p.filter((_, i) => i !== idx) : [emptyItem()])} className="p-1 text-gray-400 hover:text-red-600" aria-label="Quitar ítem">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => setItems((p) => [...p, emptyItem()])} className="flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700">
              <Plus className="w-4 h-4" /> Agregar ítem
            </button>
            <p className="text-xs text-gray-400">El precio se completa con el del catálogo y lo podés cambiar para este paciente.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border-t border-gray-100 pt-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Descuento ($)</label>
              <input value={descuento} onChange={(e) => setDescuento(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" className={input} placeholder="0" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Cuotas</label>
              <input type="number" min={1} max={48} value={cuotas} onChange={(e) => setCuotas(Math.max(1, parseInt(e.target.value) || 1))} className={input} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Válido hasta</label>
              <DateInput value={validoHasta} onChange={(e) => setValidoHasta(e.target.value)} className={input} />
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Total</p>
              {n(descuento) > 0 && <p className="text-xs text-gray-500">Subtotal {money(subtotalItems)} − {money(n(descuento))}</p>}
              <p className="text-2xl font-bold text-gray-900">{money(total)}</p>
              {cuotas > 1 && <p className="text-xs text-gray-500">{cuotas} cuotas de {money(total / cuotas)}</p>}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Forma de pago</label>
              <input value={formaPago} onChange={(e) => setFormaPago(e.target.value)} className={input} placeholder="Ej: 50% al inicio y saldo al terminar. Efectivo 10% off." />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Notas para el paciente</label>
              <input value={notas} onChange={(e) => setNotas(e.target.value)} className={input} placeholder="Ej: incluye controles, no incluye placas" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Condiciones</label>
            <textarea value={condiciones} onChange={(e) => setCondiciones(e.target.value)} rows={3} className={cn(input, 'resize-none')} />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-200">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
          <button onClick={guardar} disabled={saving} className="px-5 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-60">
            {saving ? 'Guardando…' : 'Guardar presupuesto'}
          </button>
        </div>
      </div>
    </div>
  )
}

function PagoForm({ patientId, budgets, onClose }: { patientId: string; budgets: Budget[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [tipo, setTipo] = useState('PAGO')
  const [monto, setMonto] = useState('')
  const [medio, setMedio] = useState('EFECTIVO')
  const [concepto, setConcepto] = useState('')
  const [budgetId, setBudgetId] = useState('')
  const [saving, setSaving] = useState(false)

  async function guardar() {
    if (!(n(monto) > 0)) return toast.error('Ingresá el monto')
    setSaving(true)
    try {
      await api.post(`/patients/${patientId}/account/movements`, {
        tipo, monto: n(monto), medio: tipo === 'CARGO' ? undefined : medio,
        concepto: concepto || (budgetId ? `Presupuesto N° ${budgets.find((b) => b.id === budgetId)?.numero}` : undefined),
        budgetId: budgetId || undefined,
      })
      toast.success(tipo === 'CARGO' ? 'Cargo registrado' : 'Pago registrado')
      qc.invalidateQueries({ queryKey: ['patient-account', patientId] })
      qc.invalidateQueries({ queryKey: ['patients', patientId] })
      onClose()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo registrar')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={input}>
          <option value="PAGO">Pago</option><option value="SENA">Seña</option>
          <option value="COSEGURO">Coseguro</option><option value="CARGO">Cargo (deuda)</option>
        </select>
        <input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" placeholder="Monto $" className={input} autoFocus />
        {tipo !== 'CARGO' ? (
          <select value={medio} onChange={(e) => setMedio(e.target.value)} className={input}>
            {Object.entries(MEDIOS_PAGO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : <span />}
        <select value={budgetId} onChange={(e) => setBudgetId(e.target.value)} className={input}>
          <option value="">Sin presupuesto</option>
          {budgets.filter((b) => b.estado === 'ACEPTADO').map((b) => <option key={b.id} value={b.id}>Presupuesto N° {b.numero}</option>)}
        </select>
      </div>
      <input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Concepto (opcional)" className={input} />
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancelar</button>
        <button onClick={guardar} disabled={saving} className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm disabled:opacity-60">{saving ? 'Guardando…' : 'Registrar'}</button>
      </div>
    </div>
  )
}

export function CuentaTab({ patientId }: { patientId: string }) {
  const qc = useQueryClient()
  const [editor, setEditor] = useState<{ budget?: Budget | null } | null>(null)
  const [pagoAbierto, setPagoAbierto] = useState(false)

  const { data: paciente } = usePatient(patientId)
  async function enviarPresupuesto(b: Budget) {
    try {
      await abrirWhatsApp(async () => {
        const { token } = (await api.post(`/budgets/${b.id}/link`)).data
        const url = `${window.location.origin}/presupuesto/${token}`
        const wa = waLink((paciente as any)?.telefonoWhatsapp, `Hola ${(paciente as any)?.nombre ?? ''}! Te paso el presupuesto N° ${b.numero} por ${money(b.total)}. Podés verlo y aceptarlo desde acá: ${url}`)
        if (!wa) { await navigator.clipboard?.writeText(url).catch(() => {}); toast.success('Enlace copiado (el paciente no tiene WhatsApp cargado)') }
        return wa
      })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo generar el enlace')
    }
  }
  const { data: budgets } = useQuery<Budget[]>({
    queryKey: ['patient-budgets', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/budgets`)).data,
  })
  const { data: cuenta } = useQuery<{ movimientos: Movement[]; totalCargos: number; totalPagos: number; saldo: number }>({
    queryKey: ['patient-account', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/account`)).data,
  })

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['patient-budgets', patientId] })
      qc.invalidateQueries({ queryKey: ['patient-plan', patientId] })
    qc.invalidateQueries({ queryKey: ['patient-account', patientId] })
    qc.invalidateQueries({ queryKey: ['patients', patientId] })
  }

  async function cambiarEstado(b: Budget, estado: string) {
    const txt = estado === 'ACEPTADO'
      ? `¿El paciente aceptó el presupuesto N° ${b.numero} por ${money(b.total)}? Se carga como deuda en su cuenta corriente.`
      : estado === 'PENDIENTE' && b.estado === 'ACEPTADO'
        ? 'Al volverlo a pendiente se anula el cargo en la cuenta corriente. ¿Continuar?'
        : `¿Marcar el presupuesto N° ${b.numero} como ${ESTADO_LABEL[estado].toLowerCase()}?`
    if (!(await confirmar({ titulo: 'Presupuesto', mensaje: txt, aceptar: 'Confirmar', peligro: estado === 'RECHAZADO' }))) return
    try {
      await api.post(`/budgets/${b.id}/estado`, { estado })
      toast.success(`Presupuesto ${ESTADO_LABEL[estado].toLowerCase()}`)
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo actualizar')
    }
  }

  async function eliminar(b: Budget) {
    if (!(await confirmar({ titulo: `Eliminar presupuesto N° ${b.numero}`, mensaje: 'No se puede deshacer.', aceptar: 'Eliminar', peligro: true }))) return
    try {
      await api.delete(`/budgets/${b.id}`)
      toast.success('Presupuesto eliminado')
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo eliminar')
    }
  }

  async function anularMov(m: Movement) {
    const motivo = await pedirTexto({ titulo: `Anular ${TIPOS_MOVIMIENTO[m.tipo]?.toLowerCase() ?? 'movimiento'} de ${money(m.monto)}`, mensaje: 'Queda registrado quién y por qué lo anuló.', etiqueta: 'Motivo', obligatorio: true, aceptar: 'Anular', peligro: true })
    if (!motivo?.trim()) return
    try {
      await api.post(`/account/movements/${m.id}/anular`, { motivo: motivo.trim() })
      toast.success('Movimiento anulado')
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo anular')
    }
  }

  const saldo = cuenta?.saldo ?? 0

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={cn('rounded-xl border p-4', saldo > 0 ? 'bg-red-50 border-red-200' : saldo < 0 ? 'bg-green-50 border-green-200' : 'bg-white border-gray-200')}>
          <p className="text-sm text-gray-500">{saldo > 0 ? 'Debe' : saldo < 0 ? 'Saldo a favor' : 'Saldo'}</p>
          <p className={cn('text-2xl font-bold', saldo > 0 ? 'text-red-700' : saldo < 0 ? 'text-green-700' : 'text-gray-900')}>{money(Math.abs(saldo))}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-500">Total cargado</p>
          <p className="text-xl font-semibold text-gray-900">{money(cuenta?.totalCargos ?? 0)}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-500">Total pagado</p>
          <p className="text-xl font-semibold text-gray-900">{money(cuenta?.totalPagos ?? 0)}</p>
        </div>
      </div>

      {/* Presupuestos */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2"><FileText className="w-4 h-4 text-gray-400" /> Presupuestos</h3>
          <button onClick={() => setEditor({ budget: null })} className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
            <Plus className="w-3.5 h-3.5" /> Nuevo presupuesto
          </button>
        </div>
        {!budgets?.length ? (
          <p className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">Sin presupuestos. También podés generarlo desde el odontograma.</p>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {budgets.map((b) => (
              <div key={b.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-medium text-gray-900">N° {b.numero} · {money(b.total)}{b.cuotas > 1 ? ` · ${b.cuotas} cuotas` : ''}</p>
                  <p className="text-xs text-gray-500">
                    {formatDate(b.createdAt)} · {b.items.length} ítem{b.items.length !== 1 ? 's' : ''}
                    {b.validoHasta ? ` · válido hasta ${formatDate(b.validoHasta)}` : ''}
                  </p>
                  {b.estado === 'ACEPTADO' && b.aceptadoCanal === 'ENLACE' && (
                    <p className="text-xs text-green-700">Aceptado por {b.aceptadoPor ?? 'el paciente'} desde el enlace{b.aceptadoAt ? ` el ${formatDate(b.aceptadoAt)}` : ''}</p>
                  )}
                </div>
                <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium border', ESTADO_COLORS[b.estado])}>{ESTADO_LABEL[b.estado]}</span>
                <div className="flex items-center gap-1">
                  {b.estado !== 'ACEPTADO' && (
                    <button onClick={() => cambiarEstado(b, 'ACEPTADO')} className="flex items-center gap-1 px-2 py-1 text-xs text-green-700 border border-green-200 rounded-lg hover:bg-green-50"><Check className="w-3.5 h-3.5" /> Aceptó</button>
                  )}
                  {b.estado === 'PENDIENTE' && (
                    <button onClick={() => cambiarEstado(b, 'RECHAZADO')} className="px-2 py-1 text-xs text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">Rechazó</button>
                  )}
                  {b.estado !== 'PENDIENTE' && (
                    <button onClick={() => cambiarEstado(b, 'PENDIENTE')} title="Volver a pendiente" className="p-1.5 text-gray-400 hover:text-gray-700"><RotateCcw className="w-4 h-4" /></button>
                  )}
                  {b.estado !== 'ACEPTADO' && (
                    <button onClick={() => setEditor({ budget: b })} title="Editar" className="p-1.5 text-gray-400 hover:text-gray-700"><Pencil className="w-4 h-4" /></button>
                  )}
                  {b.estado === 'PENDIENTE' && (
                    <button onClick={() => enviarPresupuesto(b)} title="Enviar por WhatsApp para que lo acepte" className="flex items-center gap-1 px-2 py-1 text-xs text-green-800 border border-green-300 rounded-lg hover:bg-green-50"><Send className="w-3.5 h-3.5" /> Enviar</button>
                  )}
                  <a href={`/imprimir/presupuesto/${b.id}`} target="_blank" rel="noreferrer" title="Imprimir / PDF" className="p-1.5 text-gray-400 hover:text-gray-700"><Printer className="w-4 h-4" /></a>
                  {b.estado !== 'ACEPTADO' && (
                    <button onClick={() => eliminar(b)} title="Eliminar" className="p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cuenta corriente */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Wallet className="w-4 h-4 text-gray-400" /> Cuenta corriente</h3>
          {!pagoAbierto && (
            <button onClick={() => setPagoAbierto(true)} className="flex items-center gap-1.5 px-3 py-1.5 border border-brand-200 text-brand-700 text-sm rounded-lg hover:bg-brand-50">
              <Plus className="w-3.5 h-3.5" /> Registrar pago
            </button>
          )}
        </div>
        {pagoAbierto && <PagoForm patientId={patientId} budgets={budgets ?? []} onClose={() => setPagoAbierto(false)} />}
        {!cuenta?.movimientos?.length ? (
          <p className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">Sin movimientos</p>
        ) : (
          <>
          <div className="md:hidden bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {cuenta.movimientos.map((m) => (
              <div key={m.id} className={cn('flex items-start gap-3 px-4 py-3', m.anulado && 'opacity-50')}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800">
                    {TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo}{m.medio ? ` · ${MEDIOS_PAGO[m.medio] ?? m.medio}` : ''}
                    {m.anulado && <span className="ml-1 text-xs text-red-600">(anulado)</span>}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{m.concepto || '—'} · {formatDateTime(m.fecha)}</p>
                  {m.anulado && m.anuladoMotivo && <p className="text-xs text-red-500">{m.anuladoMotivo}</p>}
                </div>
                <p className={cn('text-sm font-semibold whitespace-nowrap', m.tipo === 'CARGO' ? 'text-gray-900' : 'text-green-700', m.anulado && 'line-through')}>
                  {m.tipo === 'CARGO' ? '' : '−'}{money(m.monto)}
                </p>
                {!m.anulado && <button onClick={() => anularMov(m)} title="Anular" className="text-gray-300 hover:text-red-600 mt-0.5"><Ban className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
          <div className="hidden md:block bg-white rounded-xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-sm min-w-[620px]">
              <thead><tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500 uppercase">
                <th className="text-left px-4 py-2.5">Fecha</th><th className="text-left px-3 py-2.5">Tipo</th>
                <th className="text-left px-3 py-2.5">Concepto</th><th className="text-left px-3 py-2.5">Medio</th>
                <th className="text-right px-3 py-2.5">Debe</th><th className="text-right px-3 py-2.5">Haber</th><th className="w-10" />
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {cuenta.movimientos.map((m) => (
                  <tr key={m.id} className={cn(m.anulado && 'opacity-50')}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">{formatDateTime(m.fecha)}</td>
                    <td className="px-3 py-2.5">{TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo}{m.anulado && <span className="ml-1 text-xs text-red-600">(anulado)</span>}</td>
                    <td className="px-3 py-2.5 text-gray-600">{m.concepto || '—'}{m.anulado && m.anuladoMotivo ? <span className="block text-xs text-red-500">{m.anuladoMotivo}</span> : null}</td>
                    <td className="px-3 py-2.5 text-gray-600">{m.medio ? MEDIOS_PAGO[m.medio] ?? m.medio : '—'}</td>
                    <td className={cn('px-3 py-2.5 text-right', m.anulado && 'line-through')}>{m.tipo === 'CARGO' ? money(m.monto) : ''}</td>
                    <td className={cn('px-3 py-2.5 text-right text-green-700', m.anulado && 'line-through')}>{m.tipo !== 'CARGO' ? money(m.monto) : ''}</td>
                    <td className="px-2 py-2.5">
                      {!m.anulado && <button onClick={() => anularMov(m)} title="Anular" className="text-gray-300 hover:text-red-600"><Ban className="w-4 h-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {editor && <BudgetEditor patientId={patientId} budget={editor.budget} onClose={() => setEditor(null)} />}
    </div>
  )
}

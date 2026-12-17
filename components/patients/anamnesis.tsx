'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, History, Save, X, Send, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { cn, formatDateTime, waLink } from '@/lib/utils'

// Antecedentes que se muestran como alerta en la ficha y en el turno
export const ANAMNESIS_ALERTAS: { key: string; label: string; detalle?: string }[] = [
  { key: 'anticoagulantes', label: 'Toma anticoagulantes / antiagregantes', detalle: '¿Cuál?' },
  { key: 'coagulacion', label: 'Trastornos de coagulación / sangrado' },
  { key: 'diabetes', label: 'Diabetes', detalle: 'Tipo / control' },
  { key: 'hipertension', label: 'Hipertensión' },
  { key: 'cardiopatia', label: 'Cardiopatía / valvulopatía', detalle: '¿Cuál?' },
  { key: 'endocarditis', label: 'Requiere profilaxis antibiótica (endocarditis)' },
  { key: 'marcapasos', label: 'Marcapasos' },
  { key: 'embarazo', label: 'Embarazo', detalle: 'Semanas' },
  { key: 'lactancia', label: 'Lactancia' },
  { key: 'asma', label: 'Asma / problemas respiratorios' },
  { key: 'epilepsia', label: 'Epilepsia / convulsiones' },
  { key: 'infecciosas', label: 'Hepatitis, HIV u otra infectocontagiosa', detalle: '¿Cuál?' },
  { key: 'bifosfonatos', label: 'Toma o tomó bifosfonatos' },
  { key: 'radioterapia', label: 'Radioterapia de cabeza y cuello' },
  { key: 'anestesia', label: 'Reacción a anestesia local' },
  { key: 'inmunosupresion', label: 'Inmunosupresión / corticoides crónicos' },
]

// Otros antecedentes (no generan alerta)
export const ANAMNESIS_OTROS: { key: string; label: string }[] = [
  { key: 'tabaquismo', label: 'Fuma' },
  { key: 'bruxismo', label: 'Bruxismo' },
  { key: 'tiroides', label: 'Tiroides' },
  { key: 'renal', label: 'Enfermedad renal' },
  { key: 'hepatica', label: 'Enfermedad hepática' },
  { key: 'gastrico', label: 'Problemas gástricos' },
  { key: 'psiquiatrico', label: 'Tratamiento psiquiátrico' },
]

export interface AnamnesisData {
  flags?: Record<string, boolean>
  detalles?: Record<string, string>
  alergias?: string[]
  medicacion?: string
  cirugias?: string
  antecedentes?: string
  observaciones?: string
}

export interface AnamnesisVersion {
  id: string
  data: AnamnesisData
  createdAt: string
  createdByNombre: string | null
  origen?: string
  revisada?: boolean
  revisadaPor?: string | null
}

// Anamnesis de más de un año: conviene actualizarla
export const anamnesisVencida = (v?: { createdAt: string } | null) =>
  !!v && Date.now() - new Date(v.createdAt).getTime() > 365 * 86400_000

export function alertasDe(data?: AnamnesisData | null, alergiasFicha?: string[]): string[] {
  const out: string[] = []
  const alergias = Array.from(new Set([...(alergiasFicha ?? []), ...(data?.alergias ?? [])].map((a) => a.trim()).filter(Boolean)))
  alergias.forEach((a) => out.push(`Alergia: ${a}`))
  for (const a of ANAMNESIS_ALERTAS) {
    if (data?.flags?.[a.key]) {
      const det = data.detalles?.[a.key]?.trim()
      out.push(det ? `${a.label} (${det})` : a.label)
    }
  }
  return out
}

export function AlertBanner({ alertas }: { alertas: string[] }) {
  if (!alertas.length) return null
  return (
    <div className="p-3 rounded-xl bg-red-50 border border-red-200">
      <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Alertas clínicas</p>
      <div className="flex flex-wrap gap-1.5 mt-1.5">
        {alertas.map((a) => <span key={a} className="px-2 py-0.5 bg-white border border-red-200 text-red-700 text-xs rounded-full">{a}</span>)}
      </div>
    </div>
  )
}

export function useAnamnesis(patientId: string) {
  return useQuery<{ vigente: AnamnesisVersion | null; versiones: AnamnesisVersion[] }>({
    queryKey: ['patient-anamnesis', patientId],
    queryFn: async () => (await api.get(`/patients/${patientId}/anamnesis`)).data,
    enabled: !!patientId,
  })
}

// Campos del formulario (se usan en la ficha y en el formulario que completa el paciente por enlace)
export function AnamnesisFields({ f, setF, paciente = false }: {
  f: AnamnesisData
  setF: (fn: (p: AnamnesisData) => AnamnesisData) => void
  paciente?: boolean
}) {
  const [alergiaInput, setAlergiaInput] = useState('')
  const toggle = (k: string) => setF((p) => ({ ...p, flags: { ...p.flags, [k]: !p.flags?.[k] } }))
  const setDet = (k: string, v: string) => setF((p) => ({ ...p, detalles: { ...p.detalles, [k]: v } }))
  const addAlergia = () => {
    const a = alergiaInput.trim()
    if (a && !f.alergias?.includes(a)) setF((p) => ({ ...p, alergias: [...(p.alergias ?? []), a] }))
    setAlergiaInput('')
  }
  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

  const renderCheck = (k: string, label: string, detalle?: string) => (
    <div key={k} className={cn('rounded-lg border p-2.5', f.flags?.[k] ? 'border-red-200 bg-red-50/60' : 'border-gray-200')}>
      <label className="flex items-center gap-2.5 text-sm text-gray-800 cursor-pointer min-h-[28px]">
        <input type="checkbox" checked={!!f.flags?.[k]} onChange={() => toggle(k)} className="rounded w-4 h-4" />
        {label}
      </label>
      {detalle && f.flags?.[k] && (
        <input value={f.detalles?.[k] ?? ''} onChange={(e) => setDet(k, e.target.value)} placeholder={detalle} className={cn(input, 'mt-2 py-1.5')} />
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 space-y-3">
        <h3 className="font-semibold text-gray-800 text-sm">{paciente ? '¿Tenés alguna alergia? (medicamentos, látex, alimentos…)' : 'Alergias'}</h3>
        <div className="flex gap-2">
          <input value={alergiaInput} onChange={(e) => setAlergiaInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAlergia())} className={input} placeholder="Ej: Penicilina, látex, AINEs" />
          <button type="button" onClick={addAlergia} className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">Agregar</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(f.alergias ?? []).length === 0 && <span className="text-sm text-gray-400">{paciente ? 'Ninguna' : 'Sin alergias conocidas'}</span>}
          {(f.alergias ?? []).map((a) => (
            <span key={a} className="flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 text-xs rounded-full">
              {a}
              <button type="button" aria-label={`Quitar ${a}`} onClick={() => setF((p) => ({ ...p, alergias: (p.alergias ?? []).filter((x) => x !== a) }))}><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5">
        <h3 className="font-semibold text-gray-800 text-sm mb-3">
          {paciente ? 'Marcá lo que corresponda' : <>Antecedentes de riesgo <span className="font-normal text-gray-400">(se muestran como alerta)</span></>}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {ANAMNESIS_ALERTAS.map((a) => renderCheck(a.key, a.label, a.detalle))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5">
        <h3 className="font-semibold text-gray-800 text-sm mb-3">Otros antecedentes</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {ANAMNESIS_OTROS.map((a) => renderCheck(a.key, a.label))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        {([
          ['medicacion', paciente ? '¿Qué medicación tomás?' : 'Medicación actual'],
          ['cirugias', 'Cirugías / internaciones previas'],
          ['antecedentes', 'Otras enfermedades'],
          ['observaciones', paciente ? '¿Algo más que quieras contarnos?' : 'Observaciones'],
        ] as const).map(([k, l]) => (
          <div key={k}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{l}</label>
            <textarea value={(f as any)[k] ?? ''} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} rows={3} className={cn(input, 'resize-none')} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function AnamnesisTab({ patientId, alergiasFicha, telefono, nombre }: {
  patientId: string; alergiasFicha?: string[]; telefono?: string | null; nombre?: string
}) {
  const qc = useQueryClient()
  const { data, isLoading } = useAnamnesis(patientId)
  const [f, setF] = useState<AnamnesisData>({ flags: {}, detalles: {}, alergias: [] })
  const [saving, setSaving] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)

  useEffect(() => {
    const v = data?.vigente?.data
    setF({
      flags: v?.flags ?? {},
      detalles: v?.detalles ?? {},
      alergias: Array.from(new Set([...(v?.alergias ?? []), ...(alergiasFicha ?? [])])),
      medicacion: v?.medicacion ?? '',
      cirugias: v?.cirugias ?? '',
      antecedentes: v?.antecedentes ?? '',
      observaciones: v?.observaciones ?? '',
    })
  }, [data, alergiasFicha])

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['patient-anamnesis', patientId] })
    qc.invalidateQueries({ queryKey: ['patients', patientId] })
  }

  async function guardar() {
    setSaving(true)
    try {
      await api.put(`/patients/${patientId}/anamnesis`, { data: f })
      toast.success('Anamnesis guardada (nueva versión)')
      refrescar()
    } catch {
      toast.error('No se pudo guardar la anamnesis')
    } finally {
      setSaving(false)
    }
  }

  async function revisar() {
    if (!data?.vigente) return
    try {
      await api.post(`/anamnesis/${data.vigente.id}/revisar`)
      toast.success('Anamnesis revisada')
      refrescar()
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo marcar como revisada')
    }
  }

  async function enviarEnlace() {
    setEnviando(true)
    try {
      const { token } = (await api.post(`/patients/${patientId}/anamnesis/link`)).data
      const url = `${window.location.origin}/anamnesis/${token}`
      const msg = `Hola${nombre ? ` ${nombre}` : ''}! Antes de tu turno, ¿podés completar este formulario de salud? Te lleva 2 minutos: ${url}`
      const wa = waLink(telefono, msg)
      if (wa) window.open(wa, '_blank')
      else { await navigator.clipboard?.writeText(url).catch(() => {}); toast.success('Enlace copiado (el paciente no tiene WhatsApp cargado)') }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo generar el enlace')
    } finally {
      setEnviando(false)
    }
  }

  if (isLoading) return <div className="p-8 text-center text-gray-400">Cargando…</div>
  const v = data?.vigente
  const sinRevisar = v?.origen === 'PACIENTE' && v.revisada === false

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          {v
            ? <>Última actualización: {formatDateTime(v.createdAt)}{v.createdByNombre ? ` · ${v.createdByNombre}` : ''}</>
            : 'Todavía no se cargó la anamnesis de este paciente.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={enviarEnlace} disabled={enviando} className="flex items-center gap-1.5 px-3 py-2 border border-green-300 text-green-800 rounded-lg text-sm hover:bg-green-50 disabled:opacity-60">
            <Send className="w-3.5 h-3.5" /> {enviando ? 'Generando…' : 'Que la complete el paciente'}
          </button>
          {(data?.versiones?.length ?? 0) > 1 && (
            <button onClick={() => setVerHistorial((x) => !x)} className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
              <History className="w-3.5 h-3.5" /> Versiones
            </button>
          )}
          <button onClick={guardar} disabled={saving} className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white rounded-lg text-sm hover:bg-brand-700 disabled:opacity-60">
            <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>

      {sinRevisar && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-sm text-amber-900">La completó el paciente desde el enlace. Revisala con él antes de atender.</p>
          <button onClick={revisar} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm hover:bg-amber-700">
            <CheckCircle2 className="w-4 h-4" /> Marcar como revisada
          </button>
        </div>
      )}
      {!sinRevisar && anamnesisVencida(v) && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          La anamnesis tiene más de un año. Conviene actualizarla (podés mandarle el enlace al paciente).
        </div>
      )}

      {verHistorial && (
        <div className="bg-gray-50 rounded-xl border border-gray-200 p-3 text-sm space-y-1">
          {data?.versiones.map((x) => (
            <p key={x.id} className="text-gray-600">
              {formatDateTime(x.createdAt)} · {x.createdByNombre ?? '—'} · {alertasDe(x.data).length} alertas
              {x.origen === 'PACIENTE' && (x.revisada ? ` · revisada${x.revisadaPor ? ` por ${x.revisadaPor}` : ''}` : ' · sin revisar')}
            </p>
          ))}
          <p className="text-xs text-gray-400">Cada vez que se guarda queda una versión nueva; las anteriores no se modifican.</p>
        </div>
      )}

      <AnamnesisFields f={f} setF={setF} />
    </div>
  )
}

// Resumen de la anamnesis para ver de un vistazo (atención y Resumen de la ficha)
export function AnamnesisResumen({ patientId, alergiasFicha, compacto = false }: { patientId: string; alergiasFicha?: string[]; compacto?: boolean }) {
  const { data, isLoading } = useAnamnesis(patientId)
  const v = data?.vigente
  const d = v?.data
  const alertas = alertasDe(d, alergiasFicha)
  const otros = ANAMNESIS_OTROS.filter((o) => d?.flags?.[o.key]).map((o) => o.label)
  const textos = ([
    ['Medicación', d?.medicacion],
    ['Otras enfermedades', d?.antecedentes],
    ['Cirugías / internaciones', d?.cirugias],
    ['Observaciones', d?.observaciones],
  ] as const).filter(([, t]) => t && String(t).trim())
  const sinRevisar = v?.origen === 'PACIENTE' && v.revisada === false
  const href = `/dashboard/pacientes/${patientId}?tab=anamnesis`

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-sm font-semibold text-gray-900">Anamnesis</p>
        <a href={href} target={compacto ? "_blank" : undefined} rel="noreferrer" className="text-xs text-brand-700 hover:underline">{v ? 'Ver / actualizar' : 'Completar'}</a>
      </div>
      {isLoading ? <p className="text-sm text-gray-400">Cargando…</p> : !v ? (
        <p className="text-sm text-red-700">No tiene anamnesis cargada.</p>
      ) : (
        <div className="space-y-2.5">
          {/* En la atención las alertas ya están arriba, en rojo: acá no se repiten */}
          {!compacto && alertas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {alertas.map((a) => <span key={a} className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 text-xs font-medium">{a}</span>)}
            </div>
          )}
          {alertas.length === 0 && <p className="text-sm text-green-700">Sin antecedentes de riesgo ni alergias.</p>}
          {compacto && alertas.length > 0 && !otros.length && !textos.length && <p className="text-sm text-gray-500">Sin otros antecedentes (las alertas están arriba).</p>}
          {otros.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {otros.map((o) => <span key={o} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs">{o}</span>)}
            </div>
          )}
          {textos.length > 0 && (
            <dl className={cn('grid gap-x-4 gap-y-1.5 text-sm', compacto ? 'grid-cols-1' : 'sm:grid-cols-2')}>
              {textos.map(([l, t]) => (
                <div key={l}>
                  <dt className="text-xs text-gray-500">{l}</dt>
                  <dd className="text-gray-800 whitespace-pre-wrap">{t}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className={cn('text-xs', sinRevisar || anamnesisVencida(v) ? 'text-amber-700 font-medium' : 'text-gray-400')}>
            {sinRevisar ? 'Completada por el paciente, sin revisar · ' : anamnesisVencida(v) ? 'Tiene más de un año · ' : ''}
            Actualizada {formatDateTime(v.createdAt)}{v.createdByNombre ? ` · ${v.createdByNombre}` : ''}
          </p>
        </div>
      )}
    </div>
  )
}

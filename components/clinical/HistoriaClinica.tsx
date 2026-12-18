'use client'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { confirmar, pedirTexto } from '@/components/ui/dialogs'

// Historia clínica: evoluciones (con adendas, anestesia y fotos), imágenes (iniciales y
// comparación antes/después), estudios y consentimientos. Nada se edita ni se borra:
// las evoluciones se anulan con motivo y se aclaran con adendas.
import { useMemo, useRef, useState } from 'react'
import { Plus, Ban, MessageSquarePlus, Camera, ShieldCheck, Clock, FileText, Send, Images, Columns2, Printer } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { abrirWhatsApp, cn, formatDate, formatDateTime, waLink } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import {
  useAttachments, useConsents, useEvolutions, useRefreshPatient, subirArchivo, comprimirImagen, type AttachmentRow,
} from '@/hooks/useClinical'
import { EstudiosTab } from '@/components/patients/EstudiosTab'
import { ConsentModal } from './Documents'
import { Visor } from './ArchivosPaciente'

export const SLOTS_INICIALES = ['Frente', 'Sonrisa', 'Perfil derecho', 'Perfil izquierdo', 'Oclusal superior', 'Oclusal inferior', 'Lateral derecha', 'Lateral izquierda']
export const CAT_INICIAL = 'Foto inicial'
export const CAT_EVOLUCION = 'Foto evolución'
const esImg = (a: AttachmentRow) => (a.mimeType ?? '').startsWith('image/')

type Vista = 'evolucion' | 'imagenes' | 'estudios' | 'consentimientos'

export function HistoriaClinica({ patient }: { patient: any }) {
  const [vista, setVista] = useState<Vista>('evolucion')
  const { data: consents } = useConsents(patient.id)
  const pendientes = (consents ?? []).filter((c) => c.estado === 'PENDIENTE').length
  const VISTAS: { id: Vista; label: string }[] = [
    { id: 'evolucion', label: 'Evolución' },
    { id: 'imagenes', label: 'Imágenes' },
    { id: 'estudios', label: 'Estudios y archivos' },
    { id: 'consentimientos', label: `Consentimientos${pendientes ? ` (${pendientes} sin firmar)` : ''}` },
  ]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {VISTAS.map((v) => (
          <button key={v.id} onClick={() => setVista(v.id)}
            className={cn('px-3 py-1.5 rounded-full text-sm whitespace-nowrap border',
              vista === v.id ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600 hover:bg-gray-50')}>
            {v.label}
          </button>
        ))}
        <a href={`/imprimir/historia/${patient.id}`} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border border-gray-300 text-gray-600 hover:bg-gray-50">
          <Printer className="w-3.5 h-3.5" /> Historia clínica en PDF
        </a>
      </div>
      {vista === 'evolucion' && <Evoluciones patientId={patient.id} />}
      {vista === 'imagenes' && <Imagenes patientId={patient.id} />}
      {vista === 'estudios' && <EstudiosTab patientId={patient.id} />}
      {vista === 'consentimientos' && <Consentimientos patient={patient} />}
    </div>
  )
}

// ── Evoluciones ───────────────────────────────────────────────────
function Evoluciones({ patientId }: { patientId: string }) {
  const user = useUIStore((s) => s.user)
  const puedeEscribir = user?.role !== 'RECEPTIONIST'
  const { data: evs, isLoading } = useEvolutions(patientId)
  const { data: atts } = useAttachments(patientId)
  const refresh = useRefreshPatient(patientId)
  const claveEvo = `odontoapp_evo_${patientId}`
  const [texto, setTextoRaw] = useState(() => { try { return localStorage.getItem(claveEvo) ?? '' } catch { return '' } })
  const setTexto = (t: string) => { setTextoRaw(t); try { t ? localStorage.setItem(claveEvo, t) : localStorage.removeItem(claveEvo) } catch { /* */ } }
  const [abierto, setAbierto] = useState(() => !!texto)
  const [verAnuladas, setVerAnuladas] = useState(false)
  const [saving, setSaving] = useState(false)

  const { raices, adendas } = useMemo(() => {
    const ad: Record<string, any[]> = {}
    const r: any[] = []
    for (const e of evs ?? []) {
      if (e.parentId) (ad[e.parentId] ??= []).push(e)
      else r.push(e)
    }
    Object.values(ad).forEach((l) => l.sort((a, b) => a.fecha.localeCompare(b.fecha)))
    return { raices: r, adendas: ad }
  }, [evs])
  const fotosDe = (id: string) => (atts ?? []).filter((a) => a.referenciaId === id && esImg(a))

  async function guardar() {
    if (texto.trim().length < 3) return toast.error('Escribí la evolución')
    setSaving(true)
    try {
      await api.post(`/patients/${patientId}/evolutions`, { texto: texto.trim() })
      setTexto(''); setAbierto(false)
      refresh('patient-evolutions')
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar')
    } finally { setSaving(false) }
  }
  async function adenda(ev: any) {
    const t = await pedirTexto({ titulo: 'Agregar adenda', mensaje: 'Es una aclaración que se suma a esta evolución. La original no cambia.', multilinea: true, obligatorio: true, aceptar: 'Agregar' })
    if (!t?.trim()) return
    try {
      await api.post(`/evolutions/${ev.id}/adenda`, { texto: t.trim() })
      refresh('patient-evolutions')
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo agregar') }
  }
  async function anular(ev: any) {
    const motivo = await pedirTexto({ titulo: 'Anular evolución', mensaje: 'La evolución queda visible tachada, con el motivo.', etiqueta: 'Motivo (queda registrado)', obligatorio: true, aceptar: 'Anular', peligro: true })
    if (!motivo?.trim()) return
    try {
      await api.post(`/evolutions/${ev.id}/anular`, { motivo: motivo.trim() })
      refresh('patient-evolutions')
    } catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo anular') }
  }

  const lista = raices.filter((e) => verAnuladas || !e.anulada)
  const anuladas = raices.filter((e) => e.anulada).length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">Las evoluciones no se editan ni se borran: se aclaran con una adenda o se anulan con motivo.</p>
        {puedeEscribir && !abierto && (
          <button onClick={() => setAbierto(true)} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
            <Plus className="w-4 h-4" /> Nueva evolución
          </button>
        )}
      </div>
      {abierto && (
        <div className="bg-white rounded-xl border border-brand-200 p-4 space-y-2">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            placeholder="Qué se hizo, hallazgos, indicaciones…" />
          <div className="flex justify-end gap-2">
            <button onClick={() => { setAbierto(false); setTexto('') }} className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
            <button onClick={guardar} disabled={saving} className="px-4 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 disabled:opacity-60">{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      )}
      {isLoading ? <SkeletonRows rows={3} /> : lista.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sin evoluciones registradas</div>
      ) : (
        <ol className="relative border-l-2 border-gray-200 ml-2 space-y-4">
          {lista.map((e) => {
            const fotos = fotosDe(e.id)
            const d = e.datos ?? {}
            return (
              <li key={e.id} className="ml-4">
                <span className={cn('absolute -left-[7px] mt-4 w-3 h-3 rounded-full border-2 border-white', e.anulada ? 'bg-gray-300' : 'bg-brand-500')} />
                <div className={cn('bg-white rounded-xl border p-4', e.anulada ? 'border-gray-200 opacity-60' : 'border-gray-200')}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-xs text-gray-500"><b className="text-gray-700">{formatDateTime(e.fecha)}</b>{e.authorNombre ? ` · ${e.authorNombre}` : ''}</p>
                    {puedeEscribir && !e.anulada && (
                      <div className="flex gap-1">
                        <button onClick={() => adenda(e)} className="flex items-center gap-1 px-2 py-1 text-xs text-gray-500 hover:text-brand-700 hover:bg-brand-50 rounded-lg"><MessageSquarePlus className="w-3.5 h-3.5" /> Adenda</button>
                        <button onClick={() => anular(e)} className="flex items-center gap-1 px-2 py-1 text-xs text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Ban className="w-3.5 h-3.5" /> Anular</button>
                      </div>
                    )}
                  </div>
                  <p className={cn('text-sm text-gray-800 whitespace-pre-wrap mt-1.5', e.anulada && 'line-through')}>{e.texto}</p>
                  {(d.anestesia || d.carpules || d.lote) && (
                    <p className="text-xs text-gray-500 mt-2">Anestesia: {[d.anestesia, d.carpules ? `${d.carpules} carp.` : null, d.lote ? `lote ${d.lote}` : null].filter(Boolean).join(' · ')}</p>
                  )}
                  {fotos.length > 0 && (
                    <div className="flex gap-2 mt-3 overflow-x-auto">
                      {fotos.map((f) => (
                        <a key={f.id} href={f.url ?? '#'} target="_blank" rel="noreferrer" className="flex-shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.url ?? ''} alt={f.nombreArchivo} className="w-24 h-24 object-cover rounded-lg border border-gray-200" />
                        </a>
                      ))}
                    </div>
                  )}
                  {e.anulada && <p className="text-xs text-red-600 mt-2">Anulada{e.anuladaPor ? ` por ${e.anuladaPor}` : ''}: {e.anuladaMotivo}</p>}
                  {(adendas[e.id] ?? []).map((a) => (
                    <div key={a.id} className="mt-3 pl-3 border-l-2 border-amber-300">
                      <p className="text-xs text-amber-800 font-medium">Adenda · {formatDateTime(a.fecha)}{a.authorNombre ? ` · ${a.authorNombre}` : ''}</p>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">{a.texto}</p>
                    </div>
                  ))}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {anuladas > 0 && (
        <button onClick={() => setVerAnuladas((v) => !v)} className="text-xs text-gray-400 hover:text-gray-600">
          {verAnuladas ? 'Ocultar' : 'Ver'} anuladas ({anuladas})
        </button>
      )}
    </div>
  )
}

// ── Imágenes ──────────────────────────────────────────────────────
function Imagenes({ patientId }: { patientId: string }) {
  const { data: atts } = useAttachments(patientId)
  const refresh = useRefreshPatient(patientId)
  const fileRef = useRef<HTMLInputElement>(null)
  const [slot, setSlot] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const fotos = useMemo(() => (atts ?? []).filter(esImg).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [atts])
  const iniciales = fotos.filter((f) => (f.categoria ?? '').startsWith(CAT_INICIAL))
  const otras = fotos.filter((f) => !(f.categoria ?? '').startsWith(CAT_INICIAL) && f.categoria !== 'Perfil')
  const delSlot = (s: string) => iniciales.filter((f) => f.categoria === `${CAT_INICIAL}: ${s}`).pop()
  const [antes, setAntes] = useState<string>('')
  const [despues, setDespues] = useState<string>('')
  const [comparar, setComparar] = useState(false)
  const galeria = [...fotos].reverse().filter((f) => f.categoria !== 'Perfil' && f.url)
  const [visor, setVisor] = useState<number | null>(null)
  const fA = fotos.find((f) => f.id === antes) ?? iniciales[0] ?? fotos[0]
  const fD = fotos.find((f) => f.id === despues) ?? fotos[fotos.length - 1]

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    const cat = slot ? `${CAT_INICIAL}: ${slot}` : CAT_EVOLUCION
    setSubiendo(slot ?? 'otra')
    try {
      for (const f of files) {
        const blob = await comprimirImagen(f)
        await subirArchivo(patientId, blob, cat, null, `${(slot ?? 'foto').replace(/\s/g, '-').toLowerCase()}-${Date.now()}.jpg`)
      }
      refresh('attachments')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'No se pudo subir la foto')
    } finally { setSubiendo(null); setSlot(null) }
  }
  const pedir = (s: string | null) => { setSlot(s); setTimeout(() => fileRef.current?.click(), 0) }
  const titulo = (f?: AttachmentRow) => f ? `${f.categoria ?? 'Foto'} · ${formatDate(f.createdAt)}` : ''

  return (
    <div className="space-y-4">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple={!slot} className="hidden" onChange={onFile} />

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">Fotos iniciales</h3>
            <p className="text-xs text-gray-500">Cómo llegó el paciente. Tocá un recuadro para sacar o subir la foto.</p>
          </div>
          <span className="text-xs text-gray-500">{SLOTS_INICIALES.filter(delSlot).length}/{SLOTS_INICIALES.length}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SLOTS_INICIALES.map((s) => {
            const f = delSlot(s)
            return (
              <button key={s} onClick={() => pedir(s)} className="relative aspect-[4/3] rounded-lg border-2 border-dashed border-gray-200 hover:border-brand-400 overflow-hidden bg-gray-50 group">
                {f?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.url} alt={s} className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <span className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 text-xs gap-1">
                    <Camera className="w-5 h-5" /> {subiendo === s ? 'Subiendo…' : 'Agregar'}
                  </span>
                )}
                <span className="absolute bottom-0 inset-x-0 bg-black/50 text-white text-[11px] py-0.5">{s}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-semibold text-gray-900 text-sm flex items-center gap-1.5"><Images className="w-4 h-4" /> Todas las fotos ({fotos.length})</h3>
          <div className="flex gap-2">
            {fotos.length >= 2 && (
              <button onClick={() => setComparar((v) => !v)} className={cn('flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm', comparar ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 hover:bg-gray-50')}>
                <Columns2 className="w-4 h-4" /> Antes / después
              </button>
            )}
            <button onClick={() => pedir(null)} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
              <Camera className="w-4 h-4" /> {subiendo === 'otra' ? 'Subiendo…' : 'Agregar fotos'}
            </button>
          </div>
        </div>

        {comparar && fA && fD && (
          <div className="mb-4 grid grid-cols-2 gap-2">
            {[{ f: fA, set: setAntes, label: 'Antes' }, { f: fD, set: setDespues, label: 'Después' }].map(({ f, set, label }) => (
              <div key={label} className="space-y-1.5">
                <select value={f.id} onChange={(e) => set(e.target.value)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-1.5" aria-label={label}>
                  {fotos.map((x) => <option key={x.id} value={x.id}>{titulo(x)}</option>)}
                </select>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url ?? ''} alt={label} className="w-full aspect-[4/3] object-cover rounded-lg bg-gray-100" />
                <p className="text-xs font-semibold text-gray-700 text-center">{label}</p>
              </div>
            ))}
          </div>
        )}

        {otras.length === 0 && iniciales.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">Todavía no hay fotos. Las que saques en la atención aparecen acá y en la evolución del día.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {galeria.map((f, k) => (
              <button key={f.id} onClick={() => setVisor(k)} className="block text-left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url ?? ''} alt={f.nombreArchivo} className="w-full aspect-square object-cover rounded-lg border border-gray-200" />
                <p className="text-[11px] text-gray-500 mt-0.5 truncate">{formatDate(f.createdAt)} · {(f.categoria ?? '').replace(`${CAT_INICIAL}: `, '')}</p>
              </button>
            ))}
          </div>
        )}
      </div>
      {visor !== null && <Visor fotos={galeria} inicio={visor} onClose={() => setVisor(null)} />}
    </div>
  )
}

// ── Consentimientos ───────────────────────────────────────────────
function Consentimientos({ patient }: { patient: any }) {
  const { data, isLoading } = useConsents(patient.id)
  const { data: atts } = useAttachments(patient.id)
  const refresh = useRefreshPatient(patient.id)
  const [nuevo, setNuevo] = useState(false)
  const user = useUIStore((s) => s.user)

  async function reenviar(c: any) {
    const url = `${window.location.origin}/firmar/${c.token}`
    await abrirWhatsApp(async () => waLink(patient.telefonoWhatsapp, `Hola ${patient.nombre}! Te recuerdo firmar el consentimiento "${c.titulo}": ${url}`))
      .then((wa) => { if (!wa) { navigator.clipboard?.writeText(url); toast.success('Enlace copiado') } })
  }
  async function anular(c: any) {
    const motivo = await pedirTexto({ titulo: `Anular "${c.titulo}"`, etiqueta: 'Motivo (queda registrado)', obligatorio: true, aceptar: 'Anular', peligro: true })
    if (!motivo?.trim()) return
    try { await api.post(`/consents/${c.id}/anular`, { motivo }); refresh('patient-consents', 'patient-plan') }
    catch (e: any) { toast.error(e?.response?.data?.message || 'No se pudo anular') }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={() => setNuevo(true)} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700">
          <Plus className="w-4 h-4" /> Nuevo consentimiento
        </button>
      </div>
      {isLoading ? <SkeletonRows rows={3} /> : !data?.length ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sin consentimientos</div>
      ) : (
        <ul className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {data.map((c) => {
            const pdf = atts?.find((a) => a.id === c.pdfAttachmentId)
            const vencido = c.estado === 'PENDIENTE' && new Date(c.tokenExpira) < new Date()
            return (
              <li key={c.id} className="px-4 py-3 flex flex-wrap items-center gap-3">
                {c.estado === 'FIRMADO' ? <ShieldCheck className="w-5 h-5 text-green-600" /> : c.estado === 'ANULADO' ? <Ban className="w-5 h-5 text-gray-400" /> : <Clock className="w-5 h-5 text-amber-600" />}
                <div className="flex-1 min-w-[200px]">
                  <p className={cn('text-sm font-medium text-gray-900', c.estado === 'ANULADO' && 'line-through text-gray-400')}>{c.titulo}</p>
                  <p className="text-xs text-gray-500">
                    {c.estado === 'FIRMADO'
                      ? `Firmado ${formatDateTime(c.firmadoAt!)} por ${c.firmanteNombre}${c.firmanteRelacion && c.firmanteRelacion !== 'Paciente' ? ` (${c.firmanteRelacion})` : ''} · ${c.firmaCanal === 'ENLACE' ? 'desde el enlace' : 'en el consultorio'}`
                      : c.estado === 'ANULADO' ? `Anulado: ${c.anuladoMotivo}` : vencido ? 'Enlace vencido sin firmar' : `Enviado ${formatDate(c.createdAt)}, sin firmar`}
                  </p>
                  {c.hashPdf && <p className="text-[10px] text-gray-400 font-mono truncate" title={c.hashPdf}>SHA-256 {c.hashPdf.slice(0, 24)}…</p>}
                </div>
                <div className="flex gap-1.5">
                  {pdf?.url && <a href={pdf.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs hover:bg-gray-50"><FileText className="w-3.5 h-3.5" /> PDF</a>}
                  {c.estado === 'PENDIENTE' && !vencido && <button onClick={() => reenviar(c)} className="flex items-center gap-1 px-2.5 py-1.5 border border-green-300 text-green-800 rounded-lg text-xs hover:bg-green-50"><Send className="w-3.5 h-3.5" /> Reenviar</button>}
                  {c.estado !== 'ANULADO' && user?.role !== 'RECEPTIONIST' && <button onClick={() => anular(c)} className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg" aria-label="Anular"><Ban className="w-4 h-4" /></button>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {nuevo && <ConsentModal patient={patient} onClose={() => { setNuevo(false); refresh('patient-consents') }} />}
    </div>
  )
}

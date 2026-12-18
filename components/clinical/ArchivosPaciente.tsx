'use client'
import { Skeleton } from '@/components/ui/Skeleton'

// Imágenes y estudios del paciente, para consultar durante la atención (con visor grande)
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { X, ChevronLeft, ChevronRight, FileText, ImageIcon, Upload, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { cn, formatDate } from '@/lib/utils'
import { useAttachments, useRefreshPatient, subirArchivo, comprimirImagen, type AttachmentRow } from '@/hooks/useClinical'

const esImg = (a: AttachmentRow) => (a.mimeType ?? '').startsWith('image/')
const etiqueta = (a: AttachmentRow) => (a.categoria ?? 'Archivo').replace('Foto inicial: ', 'Inicial · ')

export function Visor({ fotos, inicio, onClose }: { fotos: AttachmentRow[]; inicio: number; onClose: () => void }) {
  const [i, setI] = useState(inicio)
  const f = fotos[i]
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((x) => Math.min(fotos.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [fotos.length, onClose])
  if (!f) return null
  return (
    <div className="fixed inset-0 z-[60] bg-black/90 flex flex-col" onClick={onClose} role="dialog" aria-label="Visor de imágenes">
      <div className="flex items-center justify-between px-4 py-3 text-white text-sm" onClick={(e) => e.stopPropagation()}>
        <span>{etiqueta(f)} · {formatDate(f.createdAt)} <span className="text-white/50 ml-2">{i + 1}/{fotos.length}</span></span>
        <div className="flex items-center gap-1">
          {f.url && <a href={f.url} target="_blank" rel="noreferrer" className="p-2 rounded-lg hover:bg-white/10" aria-label="Abrir original"><ExternalLink className="w-5 h-5" /></a>}
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10" aria-label="Cerrar"><X className="w-6 h-6" /></button>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center relative px-12 pb-4 min-h-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={f.url ?? ''} alt={etiqueta(f)} className="max-w-full max-h-full object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
        {i > 0 && <button onClick={(e) => { e.stopPropagation(); setI(i - 1) }} className="absolute left-2 p-2 rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Anterior"><ChevronLeft className="w-7 h-7" /></button>}
        {i < fotos.length - 1 && <button onClick={(e) => { e.stopPropagation(); setI(i + 1) }} className="absolute right-2 p-2 rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Siguiente"><ChevronRight className="w-7 h-7" /></button>}
      </div>
      <div className="flex gap-2 overflow-x-auto px-4 pb-4 justify-center" onClick={(e) => e.stopPropagation()}>
        {fotos.map((x, k) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={x.id} src={x.url ?? ''} alt="" onClick={() => setI(k)}
            className={cn('w-14 h-14 object-cover rounded-md cursor-pointer flex-shrink-0', k === i ? 'ring-2 ring-white' : 'opacity-50 hover:opacity-100')} />
        ))}
      </div>
    </div>
  )
}

export function ArchivosPaciente({ patientId }: { patientId: string }) {
  const { data, isLoading } = useAttachments(patientId)
  const refresh = useRefreshPatient(patientId)
  const [vista, setVista] = useState<'img' | 'est'>('img')
  const [visor, setVisor] = useState<number | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const fotos = useMemo(() => (data ?? []).filter((a) => esImg(a) && a.url && a.categoria !== 'Perfil')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data])
  const estudios = useMemo(() => (data ?? []).filter((a) => !esImg(a))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data])

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    setSubiendo(true)
    try {
      for (const f of files) {
        const img = f.type.startsWith('image/')
        await subirArchivo(patientId, img ? await comprimirImagen(f, 2400) : f, img ? 'Radiografía' : 'Estudio', null, f.name)
      }
      refresh('attachments')
      toast.success('Archivo subido')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'No se pudo subir')
    } finally { setSubiendo(false) }
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4">
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={subir} />
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5">
          <button onClick={() => setVista('img')} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm', vista === 'img' ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-600')}>
            <ImageIcon className="w-4 h-4" /> Imágenes <span className="text-gray-400">{fotos.length}</span>
          </button>
          <button onClick={() => setVista('est')} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm', vista === 'est' ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-600')}>
            <FileText className="w-4 h-4" /> Estudios y documentos <span className="text-gray-400">{estudios.length}</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => fileRef.current?.click()} disabled={subiendo} className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-60">
            <Upload className="w-4 h-4" /> {subiendo ? 'Subiendo…' : 'Subir RX / estudio'}
          </button>
          <Link href={`/dashboard/pacientes/${patientId}?tab=historia`} className="text-xs text-brand-700 hover:underline">Ver todo</Link>
        </div>
      </div>

      {isLoading ? <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-lg" />)}</div>
        : vista === 'img' ? (
          fotos.length === 0 ? <p className="text-sm text-gray-400 py-4 text-center">Sin imágenes todavía</p> : (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {fotos.slice(0, 18).map((f, k) => (
                <button key={f.id} onClick={() => setVisor(k)} className="group relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url ?? ''} alt={etiqueta(f)} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent text-white text-[10px] px-1.5 pt-3 pb-0.5 text-left truncate">
                    {formatDate(f.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : (
          estudios.length === 0 ? <p className="text-sm text-gray-400 py-4 text-center">Sin estudios cargados</p> : (
            <ul className="divide-y divide-gray-100">
              {estudios.map((a) => (
                <li key={a.id}>
                  <a href={a.url ?? '#'} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-2.5 hover:bg-gray-50 rounded-lg px-1">
                    <FileText className="w-5 h-5 text-gray-400 flex-shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-gray-900 truncate">{a.nombreArchivo}</span>
                      <span className="block text-xs text-gray-500">{a.categoria ?? 'Archivo'} · {formatDate(a.createdAt)}</span>
                    </span>
                    <ExternalLink className="w-4 h-4 text-gray-300" />
                  </a>
                </li>
              ))}
            </ul>
          )
        )}
      {visor !== null && <Visor fotos={fotos} inicio={visor} onClose={() => setVisor(null)} />}
    </div>
  )
}

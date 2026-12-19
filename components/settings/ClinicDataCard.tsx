'use client'
import { useSedes } from '@/components/settings/FranjasEditor'

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Save } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useClinic } from '@/hooks/useCatalog'
import { useUIStore } from '@/stores/ui.store'

const CAMPOS = [
  ['nombre', 'Nombre (como lo ven los pacientes)', 'Ej: Consultorio Echaide'],
  ['direccion', 'Dirección', 'Calle 58 N° 1234'],
  ['localidad', 'Localidad', 'La Plata'],
  ['telefono', 'Teléfono', '+54 9 221 …'],
  ['email', 'Email', 'turnos@…'],
  ['cuit', 'CUIT', '20-12345678-9'],
  ['recetaUrl', 'Sistema de receta electrónica (link)', 'https://…'],
] as const

// Datos del consultorio: se usan en presupuestos, mensajes de WhatsApp,
// recordatorios ({consultorio}), liquidaciones y el acceso a receta electrónica.
// Achica la imagen (máx. 480 px) y la guarda como data URL, sin depender de otro servicio
function achicarLogo(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      res(c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9))
    }
    img.onerror = rej
    img.src = URL.createObjectURL(file)
  })
}

export default function ClinicDataCard() {
  const { data: sedes } = useSedes()
  const qc = useQueryClient()
  const user = useUIStore((s) => s.user)
  const esAdmin = user?.role === 'ADMIN'
  const { data } = useClinic()
  const [f, setF] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!data) return
    const v: Record<string, string> = {}
    CAMPOS.forEach(([k]) => (v[k] = (data as any)[k] ?? ''))
    v.logoUrl = (data as any).logoUrl ?? ''
    setF(v)
  }, [data])

  async function guardar() {
    setSaving(true)
    try {
      await api.put('/settings/clinic', f)
      toast.success('Datos guardados')
      qc.invalidateQueries({ queryKey: ['clinic-settings'] })
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudieron guardar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Building2 className="w-4 h-4 text-brand-600" /> Datos generales</h2>
        <p className="text-sm text-gray-500 mt-0.5">Nombre, logo y contacto. Aparecen en presupuestos, mensajes de WhatsApp, recordatorios y el enlace de turnos.</p>
      </div>
      {!!sedes?.length && (
        <p className="text-sm text-brand-800 bg-brand-50 border border-brand-200 rounded-lg px-3 py-2">
          Atienden en {sedes.length} {sedes.length === 1 ? 'lugar' : 'lugares'} ({sedes.map((x) => x.nombre).join(', ')}): la dirección de cada uno se carga abajo, en <a href="#consultorios" className="underline">Lugares de atención</a>.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CAMPOS.filter(([k]) => !(sedes?.length && (k === 'direccion' || k === 'localidad'))).map(([k, label, ph]) => (
          <div key={k} className={k === 'recetaUrl' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
            <input value={f[k] ?? ''} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} placeholder={ph} disabled={!esAdmin}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50" />
          </div>
        ))}
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Logo</label>
        <div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.logoUrl ? <img src={f.logoUrl} alt="Logo" className="h-14 w-auto max-w-[180px] object-contain rounded border border-gray-100 p-1" /> : <span className="text-sm text-gray-500">Sin logo</span>}
          {esAdmin && (
            <>
              <label className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 cursor-pointer">
                {f.logoUrl ? 'Cambiar' : 'Subir imagen'}
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0]; e.target.value = ''
                  if (!file) return
                  try { const url = await achicarLogo(file); setF((p) => ({ ...p, logoUrl: url })); toast.message('Logo listo. Tocá Guardar para aplicarlo.') }
                  catch { toast.error('No se pudo leer la imagen') }
                }} />
              </label>
              {f.logoUrl && <button onClick={() => setF((p) => ({ ...p, logoUrl: '' }))} className="text-sm text-gray-500 hover:text-red-600">Quitar</button>}
            </>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-1">Sale en presupuestos, historia clínica y en lo que ve el paciente. Mejor con fondo transparente o blanco.</p>
      </div>
      {esAdmin ? (
        <button onClick={guardar} disabled={saving} className="flex items-center gap-2 px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-60">
          <Save className="w-4 h-4" /> {saving ? 'Guardando…' : 'Guardar'}
        </button>
      ) : (
        <p className="text-xs text-gray-400">Solo un administrador puede modificar estos datos.</p>
      )}
    </div>
  )
}

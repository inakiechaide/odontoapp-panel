'use client'

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Save } from 'lucide-react'
import { toast } from 'sonner'
import api from '@/lib/api'
import { useClinic } from '@/hooks/useCatalog'
import { useUIStore } from '@/stores/ui.store'

const CAMPOS = [
  ['nombre', 'Nombre del consultorio', 'Consultorio Odontológico …'],
  ['direccion', 'Dirección', 'Calle 58 N° 1234'],
  ['localidad', 'Localidad', 'La Plata'],
  ['telefono', 'Teléfono', '+54 9 221 …'],
  ['email', 'Email', 'turnos@…'],
  ['cuit', 'CUIT', '20-12345678-9'],
  ['logoUrl', 'Logo (link a la imagen)', 'https://…/logo.png'],
  ['recetaUrl', 'Sistema de receta electrónica (link)', 'https://…'],
] as const

// Datos del consultorio: se usan en presupuestos, mensajes de WhatsApp,
// recordatorios ({consultorio}), liquidaciones y el acceso a receta electrónica.
export default function ClinicDataCard() {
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
    setF(v)
  }, [data])

  async function guardar() {
    setSaving(true)
    try {
      await api.put('/settings/clinic', f)
      toast.success('Datos del consultorio guardados')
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
        <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Building2 className="w-4 h-4 text-brand-600" /> Datos del consultorio</h2>
        <p className="text-sm text-gray-400 mt-0.5">Aparecen en presupuestos, mensajes de WhatsApp, recordatorios y liquidaciones.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CAMPOS.map(([k, label, ph]) => (
          <div key={k} className={k === 'logoUrl' || k === 'recetaUrl' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
            <input value={f[k] ?? ''} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} placeholder={ph} disabled={!esAdmin}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50" />
          </div>
        ))}
      </div>
      {f.logoUrl && <img src={f.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />}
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

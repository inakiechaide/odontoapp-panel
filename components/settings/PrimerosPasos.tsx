'use client'

// Lista de primeros pasos: qué falta configurar para usar el sistema completo
import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, X } from 'lucide-react'
import api from '@/lib/api'
import { useWhatsappEstado } from '@/lib/whatsapp'
import { cn } from '@/lib/utils'
import { useClinic, useDentists, useObrasSociales, useTreatmentsCatalog } from '@/hooks/useCatalog'

export default function PrimerosPasos() {
  const [oculto, setOculto] = useState(() => { try { return localStorage.getItem('odontoapp_primeros_pasos') === 'ok' } catch { return false } })
  const { data: clinic } = useClinic()
  const { data: dentists } = useDentists()
  const { data: trats } = useTreatmentsCatalog()
  const { lista: obras } = useObrasSociales()
  const { data: wa } = useWhatsappEstado()
  const { data: feriados } = useQuery<any[]>({ queryKey: ['feriados', new Date().getFullYear()], queryFn: async () => (await api.get('/feriados', { params: { anio: new Date().getFullYear() } })).data })

  const pasos = [
    { ok: !!(clinic?.nombre && clinic?.telefono && clinic?.direccion), t: 'Consultorio: nombre, teléfono y dirección', href: '/dashboard/configuracion?s=consultorio' },
    { ok: !!clinic?.logoUrl, t: 'Logo para presupuestos e historia clínica', href: '/dashboard/configuracion?s=consultorio' },
    { ok: (dentists ?? []).some((d: any) => d.schedules?.some((s: any) => s.activo)), t: 'Profesionales con sus horarios de atención', href: '/dashboard/odontologos' },
    { ok: (trats ?? []).filter((t) => Number(t.precioArs ?? 0) > 0).length >= 3, t: 'Prestaciones con precio', href: '/dashboard/prestaciones' },
    { ok: (obras ?? []).length > 0, t: 'Obras sociales con las que trabajás', href: '/dashboard/obras-sociales' },
    { ok: (feriados ?? []).length > 0, t: 'Feriados del año', href: '/dashboard/configuracion?s=agenda' },
    { ok: !!wa?.connected, t: 'WhatsApp conectado para recordatorios', href: '/dashboard/configuracion?s=whatsapp' },
  ]
  const hechos = pasos.filter((p) => p.ok).length
  if (oculto || !clinic) return null
  return (
    <div className="bg-white rounded-xl border border-brand-200 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900">{hechos === pasos.length ? '¡Configuración completa!' : `Para dejar todo listo: te faltan ${pasos.length - hechos} paso${pasos.length - hechos > 1 ? 's' : ''}`}</h2>
          <p className="text-sm text-gray-500">{hechos === pasos.length ? 'Ya podés ocultar este aviso.' : `${hechos} de ${pasos.length} listos`}</p>
        </div>
        <button onClick={() => { setOculto(true); try { localStorage.setItem('odontoapp_primeros_pasos', 'ok') } catch { /* */ } }} aria-label="Ocultar" className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 my-3"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(hechos / pasos.length) * 100}%` }} /></div>
      <ul className="space-y-1.5">
        {pasos.filter((p) => !p.ok).map((p) => (
          <li key={p.t}>
            <Link href={p.href} className={cn('flex items-center gap-2 text-sm', p.ok ? 'text-gray-500' : 'text-gray-900 hover:text-brand-700')}>
              {p.ok ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <Circle className="w-4 h-4 text-gray-300" />}
              <span className={cn(p.ok && 'line-through')}>{p.t}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

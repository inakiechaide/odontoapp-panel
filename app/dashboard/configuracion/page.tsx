'use client'

import { Suspense, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Building2, CalendarDays, Globe, MessageCircle, FileText, UserCircle, ChevronRight, Stethoscope, ClipboardList, Bell, UserCog } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui.store'
import AiSettingsCard from '@/components/settings/AiSettingsCard'
import ChangePasswordCard from '@/components/settings/ChangePasswordCard'
import ScheduleCard from '@/components/settings/ScheduleCard'
import ClinicDataCard from '@/components/settings/ClinicDataCard'
import TemplatesCard from '@/components/settings/TemplatesCard'
import FeriadosCard from '@/components/settings/FeriadosCard'
import PrimerosPasos from '@/components/settings/PrimerosPasos'
import ReservasOnlineCard from '@/components/settings/ReservasOnlineCard'
import WhatsAppCard from '@/components/settings/WhatsAppCard'

// Configuración ordenada por secciones. Cada sección tiene su dirección (?s=whatsapp) para poder enlazarla.
type Seccion = { id: string; titulo: string; detalle: string; icon: any; soloAdmin?: boolean }
const SECCIONES: Seccion[] = [
  { id: 'consultorio', titulo: 'Consultorio', detalle: 'Datos, logo y lugares de atención', icon: Building2, soloAdmin: true },
  { id: 'agenda', titulo: 'Agenda', detalle: 'Feriados, horarios y prestaciones', icon: CalendarDays },
  { id: 'turnos-online', titulo: 'Turnos por internet', detalle: 'Enlace para que los pacientes reserven', icon: Globe, soloAdmin: true },
  { id: 'whatsapp', titulo: 'WhatsApp', detalle: 'Conexión y respuestas automáticas', icon: MessageCircle },
  { id: 'documentos', titulo: 'Documentos', detalle: 'Consentimientos, certificados e indicaciones', icon: FileText, soloAdmin: true },
  { id: 'cuenta', titulo: 'Mi cuenta', detalle: 'Contraseña', icon: UserCircle },
]
const ROLES: Record<string, string> = { ADMIN: 'Administrador', DENTIST: 'Profesional', RECEPTIONIST: 'Recepción', ASSISTANT: 'Asistente' }

// Enlaces viejos con #ancla
const ALIAS: Record<string, string> = { feriados: 'agenda', 'turnos-online': 'turnos-online', consultorios: 'consultorio' }

export default function ConfiguracionPage() {
  return (
    <Suspense fallback={null}>
      <Configuracion />
    </Suspense>
  )
}

function Configuracion() {
  const user = useUIStore((s) => s.user)
  const esAdmin = user?.role === 'ADMIN'
  const router = useRouter()
  const params = useSearchParams()
  const secciones = useMemo(() => SECCIONES.filter((s) => esAdmin || !s.soloAdmin), [esAdmin])

  const pedida = params.get('s') ?? ''
  const actual = secciones.find((s) => s.id === pedida)?.id ?? secciones[0]?.id

  // Compatibilidad con enlaces del tipo /dashboard/configuracion#whatsapp
  useEffect(() => {
    const h = window.location.hash.replace('#', '')
    if (!h) return
    const id = ALIAS[h] ?? h
    if (SECCIONES.some((s) => s.id === id)) router.replace(`/dashboard/configuracion?s=${id}`, { scroll: false })
  }, [router])

  // En el celular, la sección elegida queda a la vista en la fila de botones
  useEffect(() => {
    document.querySelector('nav [data-activa]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [actual])

  const ir = (id: string) => router.replace(`/dashboard/configuracion?s=${id}`, { scroll: false })
  const titulo = secciones.find((s) => s.id === actual)

  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Configuración</h1>
        <p className="text-sm text-gray-500">Todo lo que se ajusta una vez y queda.</p>
      </div>

      {esAdmin && <PrimerosPasos />}

      {/* Celular: secciones en una fila que se desliza */}
      <nav className="lg:hidden -mx-4 px-4 overflow-x-auto" aria-label="Secciones">
        <div className="flex gap-2 w-max pb-1">
          {secciones.map((s) => (
            <button key={s.id} onClick={() => ir(s.id)} data-activa={actual === s.id || undefined}
              className={cn('flex items-center gap-1.5 px-3 py-2 rounded-full text-sm border whitespace-nowrap',
                actual === s.id ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200')}>
              <s.icon className="w-4 h-4" /> {s.titulo}
            </button>
          ))}
        </div>
      </nav>

      <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-6">
        {/* Escritorio: menú lateral */}
        <nav className="hidden lg:block" aria-label="Secciones">
          <ul className="sticky top-20 space-y-1">
            {secciones.map((s) => (
              <li key={s.id}>
                <button onClick={() => ir(s.id)}
                  className={cn('w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg transition-colors',
                    actual === s.id ? 'bg-brand-50 text-brand-800' : 'text-gray-700 hover:bg-gray-50')}>
                  <s.icon className={cn('w-4.5 h-4.5 mt-0.5 shrink-0', actual === s.id ? 'text-brand-600' : 'text-gray-400')} />
                  <span>
                    <span className="block text-sm font-medium">{s.titulo}</span>
                    <span className="block text-xs text-gray-500">{s.detalle}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section className="space-y-5 min-w-0" aria-label={titulo?.titulo}>
          {actual === 'consultorio' && <ClinicDataCard />}

          {actual === 'agenda' && (
            <>
              {esAdmin && <FeriadosCard />}
              {user?.role === 'DENTIST' && <ScheduleCard dentistId="me" titulo="Mis horarios de atención" />}
              {esAdmin && (
                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                  <Atajo href="/dashboard/odontologos" icon={Stethoscope} titulo="Horarios de cada profesional" detalle="Días, horas y en qué consultorio atiende cada uno" />
                  <Atajo href="/dashboard/prestaciones" icon={ClipboardList} titulo="Prestaciones" detalle="Duración y precio de cada tratamiento" />
                  <Atajo href="/dashboard/equipo" icon={UserCog} titulo="Equipo y permisos" detalle="Usuarios del panel y qué puede hacer cada uno" />
                </div>
              )}
              {!esAdmin && user?.role !== 'DENTIST' && <p className="text-sm text-gray-500">Los horarios y feriados los configura un administrador.</p>}
            </>
          )}

          {actual === 'turnos-online' && <ReservasOnlineCard />}

          {actual === 'whatsapp' && (
            <>
              <WhatsAppCard />
              {esAdmin && <AiSettingsCard />}
              <div className="bg-white rounded-xl border border-gray-200">
                <Atajo href="/dashboard/recordatorios" icon={Bell} titulo="Recordatorios de turnos" detalle="Mensaje, hora de envío y quiénes ya lo recibieron" />
              </div>
            </>
          )}

          {actual === 'documentos' && <TemplatesCard />}

          {actual === 'cuenta' && (
            <>
              <div className="bg-white rounded-xl border border-gray-200 p-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold shrink-0">
                  {`${user?.nombre?.[0] ?? ''}${user?.apellido?.[0] ?? ''}`.toUpperCase() || '·'}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 truncate">{[user?.nombre, user?.apellido].filter(Boolean).join(' ')}</p>
                  <p className="text-sm text-gray-500 truncate">{user?.email}{user?.role ? ` · ${ROLES[user.role] ?? user.role}` : ''}</p>
                </div>
              </div>
              <ChangePasswordCard />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Atajo({ href, icon: Icon, titulo, detalle }: { href: string; icon: any; titulo: string; detalle: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-4 hover:bg-gray-50 first:rounded-t-xl last:rounded-b-xl">
      <Icon className="w-5 h-5 text-gray-400 shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-gray-900">{titulo}</span>
        <span className="block text-xs text-gray-500">{detalle}</span>
      </span>
      <ChevronRight className="w-4 h-4 text-gray-400" />
    </Link>
  )
}

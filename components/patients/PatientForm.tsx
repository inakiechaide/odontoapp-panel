'use client'
import { DateInput } from '@/components/ui/DateTime'

// Formulario único de paciente: se usa en "Nuevo paciente", en el alta rápida
// desde la agenda (modo compacto) y para editar la ficha.
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, X } from 'lucide-react'
import api from '@/lib/api'
import { cn, normalizeArPhone, validateCuil } from '@/lib/utils'
import { useObrasSociales } from '@/hooks/useCatalog'
import type { Patient } from '@/types'

export interface PatientFormValues {
  nombre: string
  apellido: string
  dni: string
  cuil: string
  telefonoWhatsapp: string
  email: string
  fechaNacimiento: string
  direccion: string
  localidad: string
  provincia: string
  obraSocial: string
  nroAfiliado: string
  planObraSocial: string
  alergias: string[]
  notasMedicas: string
  motivoPrimeraConsulta: string
  comoNosConocio: string
  contactoEmergenciaNombre: string
  contactoEmergenciaTel: string
  tutorNombre: string
  tutorDni: string
  tutorRelacion: string
}

interface Duplicate {
  id: string
  nombre: string
  apellido: string
  dni?: string | null
  telefonoWhatsapp?: string | null
}

interface PatientFormProps {
  defaultValues?: Partial<Patient> | Partial<PatientFormValues>
  onSubmit: (data: Record<string, unknown>) => Promise<void>
  isLoading?: boolean
  compact?: boolean
  submitLabel?: string
  onCancel?: () => void
  excludeId?: string
}

function initial(d?: Partial<Patient> | Partial<PatientFormValues>): PatientFormValues {
  const v = (d ?? {}) as any
  return {
    nombre: v.nombre ?? '',
    apellido: v.apellido ?? '',
    dni: v.dni ?? '',
    cuil: v.cuil ?? '',
    telefonoWhatsapp: v.telefonoWhatsapp ?? '',
    email: v.email ?? '',
    fechaNacimiento: v.fechaNacimiento ? String(v.fechaNacimiento).slice(0, 10) : '',
    direccion: v.direccion ?? '',
    localidad: v.localidad ?? '',
    provincia: v.provincia ?? 'Buenos Aires',
    obraSocial: v.obraSocial ?? '',
    nroAfiliado: v.nroAfiliado ?? '',
    planObraSocial: v.planObraSocial ?? '',
    alergias: Array.isArray(v.alergias) ? v.alergias : [],
    notasMedicas: v.notasMedicas ?? '',
    motivoPrimeraConsulta: v.motivoPrimeraConsulta ?? '',
    comoNosConocio: v.comoNosConocio ?? '',
    contactoEmergenciaNombre: v.contactoEmergenciaNombre ?? '',
    contactoEmergenciaTel: v.contactoEmergenciaTel ?? '',
    tutorNombre: v.tutorNombre ?? '',
    tutorDni: v.tutorDni ?? '',
    tutorRelacion: v.tutorRelacion ?? '',
  }
}

export function PatientForm({
  defaultValues, onSubmit, isLoading, compact, submitLabel, onCancel, excludeId,
}: PatientFormProps) {
  const [f, setF] = useState<PatientFormValues>(() => initial(defaultValues))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [alergiaInput, setAlergiaInput] = useState('')
  const [dupes, setDupes] = useState<Duplicate[]>([])
  const { opciones } = useObrasSociales()

  useEffect(() => { setF(initial(defaultValues)) }, [defaultValues])

  const set = (k: keyof PatientFormValues, v: any) => setF((p) => ({ ...p, [k]: v }))
  const telNorm = useMemo(() => normalizeArPhone(f.telefonoWhatsapp), [f.telefonoWhatsapp])
  const planes = opciones.find((o) => o.value === f.obraSocial)?.planes ?? []
  const tieneOS = !!f.obraSocial && f.obraSocial !== 'PARTICULAR'
  const anios = f.fechaNacimiento ? Math.floor((Date.now() - new Date(f.fechaNacimiento).getTime()) / (365.25 * 86400_000)) : null
  const esMenor = anios != null && anios < 18
  const [verTutor, setVerTutor] = useState(false)

  // Aviso de posibles duplicados (DNI, WhatsApp o mismo nombre y apellido)
  async function checkDupes() {
    const params: Record<string, string> = {}
    if (/^\d{7,8}$/.test(f.dni)) params.dni = f.dni
    if (telNorm) params.telefono = telNorm
    if (f.nombre.trim().length >= 2 && f.apellido.trim().length >= 2) {
      params.nombre = f.nombre.trim()
      params.apellido = f.apellido.trim()
    }
    if (!Object.keys(params).length) return setDupes([])
    if (excludeId) params.excludeId = excludeId
    try {
      const r = await api.get('/patients/check-duplicates', { params })
      setDupes(Array.isArray(r.data) ? r.data : [])
    } catch { /* el aviso es opcional */ }
  }

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (f.nombre.trim().length < 2) e.nombre = 'Mínimo 2 letras'
    if (f.apellido.trim().length < 2) e.apellido = 'Mínimo 2 letras'
    if (f.dni && !/^\d{7,8}$/.test(f.dni)) e.dni = '7 u 8 números, sin puntos'
    if (f.cuil && !validateCuil(f.cuil)) e.cuil = 'CUIL inválido'
    if (f.telefonoWhatsapp && !telNorm) e.telefonoWhatsapp = 'Cargalo con característica y número (ej: 249 412-3456)'
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Email inválido'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (!validate()) return
    await onSubmit({
      nombre: f.nombre.trim(),
      apellido: f.apellido.trim(),
      dni: f.dni || undefined,
      cuil: f.cuil ? f.cuil.replace(/\D/g, '') : undefined,
      telefonoWhatsapp: telNorm || undefined,
      email: f.email.trim() || undefined,
      fechaNacimiento: f.fechaNacimiento || undefined,
      direccion: f.direccion.trim() || undefined,
      localidad: f.localidad.trim() || undefined,
      provincia: f.provincia.trim() || undefined,
      obraSocial: f.obraSocial || undefined,
      nroAfiliado: tieneOS ? f.nroAfiliado.trim() || undefined : undefined,
      planObraSocial: tieneOS ? f.planObraSocial.trim() || undefined : undefined,
      alergias: f.alergias,
      ...(compact && !f.notasMedicas.trim() ? {} : { notasMedicas: f.notasMedicas.trim() || null }),
      ...(compact && !f.motivoPrimeraConsulta.trim() ? {} : { motivoPrimeraConsulta: f.motivoPrimeraConsulta.trim() || null }),
      ...(compact && !f.comoNosConocio.trim() ? {} : { comoNosConocio: f.comoNosConocio.trim() || null }),
      ...(compact && !f.contactoEmergenciaNombre.trim() ? {} : { contactoEmergenciaNombre: f.contactoEmergenciaNombre.trim() || null }),
      ...(compact && !f.contactoEmergenciaTel.trim() ? {} : { contactoEmergenciaTel: f.contactoEmergenciaTel.trim() || null }),
      ...(compact && !f.tutorNombre.trim() ? {} : { tutorNombre: f.tutorNombre.trim() || null }),
      ...(compact && !f.tutorDni.trim() ? {} : { tutorDni: f.tutorDni.trim() || null }),
      ...(compact && !f.tutorRelacion.trim() ? {} : { tutorRelacion: f.tutorRelacion.trim() || null }),
    })
  }

  const addAlergia = () => {
    const a = alergiaInput.trim()
    if (a && !f.alergias.includes(a)) set('alergias', [...f.alergias, a])
    setAlergiaInput('')
  }

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent'
  const label = 'block text-sm font-medium text-gray-700 mb-1'
  const err = (k: string) => errors[k] && <p className="text-red-500 text-xs mt-1">{errors[k]}</p>

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>Nombre *</label>
          <input value={f.nombre} onChange={(e) => set('nombre', e.target.value)} onBlur={checkDupes}
            className={input} placeholder="María" autoFocus={compact} />
          {err('nombre')}
        </div>
        <div>
          <label className={label}>Apellido *</label>
          <input value={f.apellido} onChange={(e) => set('apellido', e.target.value)} onBlur={checkDupes}
            className={input} placeholder="González" />
          {err('apellido')}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>DNI</label>
          <input value={f.dni} onChange={(e) => set('dni', e.target.value.replace(/\D/g, ''))} onBlur={checkDupes}
            className={input} placeholder="35123456" maxLength={8} inputMode="numeric" />
          {err('dni')}
        </div>
        <div>
          <label className={label}>WhatsApp</label>
          <input value={f.telefonoWhatsapp} onChange={(e) => set('telefonoWhatsapp', e.target.value)} onBlur={checkDupes}
            className={input} placeholder="249 412-3456" inputMode="tel" />
          {errors.telefonoWhatsapp
            ? err('telefonoWhatsapp')
            : f.telefonoWhatsapp && telNorm
              ? <p className="text-xs text-green-700 mt-1">Se guarda como {telNorm}</p>
              : <p className="text-xs text-gray-400 mt-1">Característica + número. El 54 9 se agrega solo.</p>}
        </div>
      </div>

      {dupes.length > 0 && (
        <div className="flex gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-medium text-amber-800">¿Ya está cargado? Encontramos pacientes parecidos:</p>
            <ul className="mt-1 space-y-0.5">
              {dupes.map((d) => (
                <li key={d.id} className="text-amber-800">
                  <Link href={`/dashboard/pacientes/${d.id}`} className="underline" target="_blank">
                    {d.apellido}, {d.nombre}
                  </Link>
                  {d.dni ? ` · DNI ${d.dni}` : ''}{d.telefonoWhatsapp ? ` · ${d.telefonoWhatsapp}` : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!compact && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>CUIL</label>
              <input value={f.cuil} onChange={(e) => set('cuil', e.target.value)} className={input} placeholder="20-35123456-7" />
              {err('cuil')}
            </div>
            <div>
              <label className={label}>Fecha de nacimiento</label>
              <DateInput value={f.fechaNacimiento} onChange={(e) => set('fechaNacimiento', e.target.value)} className={input} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Email</label>
              <input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} className={input} placeholder="maria@gmail.com" />
              {err('email')}
            </div>
            <div>
              <label className={label}>Dirección</label>
              <input value={f.direccion} onChange={(e) => set('direccion', e.target.value)} className={input} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Localidad</label>
              <input value={f.localidad} onChange={(e) => set('localidad', e.target.value)} className={input} placeholder="Tandil" />
            </div>
            <div>
              <label className={label}>Provincia</label>
              <input value={f.provincia} onChange={(e) => set('provincia', e.target.value)} className={input} />
            </div>
          </div>
        </>
      )}

      <div>
        <label className={label}>Obra social</label>
        <select value={f.obraSocial} onChange={(e) => set('obraSocial', e.target.value)} className={input}>
          <option value="">Particular / Sin obra social</option>
          {opciones.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {tieneOS && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={label}>Nro de afiliado</label>
            <input value={f.nroAfiliado} onChange={(e) => set('nroAfiliado', e.target.value)} className={input} />
          </div>
          <div>
            <label className={label}>Plan</label>
            {planes.length > 0 ? (
              <select value={f.planObraSocial} onChange={(e) => set('planObraSocial', e.target.value)} className={input}>
                <option value="">—</option>
                {planes.map((p) => <option key={p} value={p}>{p}</option>)}
                {f.planObraSocial && !planes.includes(f.planObraSocial) && <option value={f.planObraSocial}>{f.planObraSocial}</option>}
              </select>
            ) : (
              <input value={f.planObraSocial} onChange={(e) => set('planObraSocial', e.target.value)} className={input} placeholder="310" />
            )}
          </div>
        </div>
      )}

      {!compact && (
        <div>
          <label className={label}>Notas / descripción del paciente</label>
          <textarea value={f.notasMedicas} onChange={(e) => set('notasMedicas', e.target.value)} rows={5}
            className={cn(input, 'resize-y leading-relaxed')} placeholder="Antecedentes, situación, observaciones generales…" />
        </div>
      )}

      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={label}>Motivo de la primera consulta</label>
            <input value={f.motivoPrimeraConsulta} onChange={(e) => set('motivoPrimeraConsulta', e.target.value)} className={input} placeholder="Ej: dolor en muela de abajo" />
          </div>
          <div>
            <label className={label}>¿Cómo nos conoció?</label>
            <select value={f.comoNosConocio} onChange={(e) => set('comoNosConocio', e.target.value)} className={input}>
              <option value="">—</option>
              {['Recomendación de un paciente', 'Instagram', 'Facebook', 'Google', 'Cartilla de la obra social', 'Pasó por el consultorio', 'Otro'].map((o) => <option key={o}>{o}</option>)}
              {f.comoNosConocio && !['Recomendación de un paciente', 'Instagram', 'Facebook', 'Google', 'Cartilla de la obra social', 'Pasó por el consultorio', 'Otro'].includes(f.comoNosConocio) && <option>{f.comoNosConocio}</option>}
            </select>
          </div>
          <div>
            <label className={label}>Contacto de emergencia</label>
            <input value={f.contactoEmergenciaNombre} onChange={(e) => set('contactoEmergenciaNombre', e.target.value)} className={input} placeholder="Nombre y vínculo" />
          </div>
          <div>
            <label className={label}>Teléfono de emergencia</label>
            <input value={f.contactoEmergenciaTel} onChange={(e) => set('contactoEmergenciaTel', e.target.value)} className={input} inputMode="tel" />
          </div>
        </div>
      )}

      {!compact && (esMenor || verTutor || !!f.tutorNombre) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
          <p className="text-sm font-medium text-amber-900">{esMenor ? `Menor de edad (${anios} años): datos del adulto responsable` : 'Adulto responsable / tutor'}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={f.tutorNombre} onChange={(e) => set('tutorNombre', e.target.value)} className={input} placeholder="Nombre y apellido" />
            <input value={f.tutorDni} onChange={(e) => set('tutorDni', e.target.value.replace(/\D/g, '').slice(0, 9))} className={input} placeholder="DNI" inputMode="numeric" />
            <select value={f.tutorRelacion} onChange={(e) => set('tutorRelacion', e.target.value)} className={input}>
              <option value="">Vínculo…</option>
              {['Madre', 'Padre', 'Tutor/a', 'Abuelo/a', 'Otro'].map((o) => <option key={o}>{o}</option>)}
            </select>
          </div>
          <p className="text-xs text-amber-800">Es quien firma los consentimientos.</p>
        </div>
      )}
      {!compact && !esMenor && !verTutor && !f.tutorNombre && (
        <button type="button" onClick={() => setVerTutor(true)} className="text-xs text-brand-700 hover:underline">+ Agregar adulto responsable / tutor</button>
      )}

      {!compact && (
        <div>
          <label className={label}>Alergias</label>
          <div className="flex gap-2 mb-2">
            <input value={alergiaInput} onChange={(e) => setAlergiaInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAlergia())}
              className={input} placeholder="Ej: Penicilina" />
            <button type="button" onClick={addAlergia} className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">Agregar</button>
          </div>
          {f.alergias.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {f.alergias.map((a) => (
                <span key={a} className="flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 text-xs rounded-full">
                  {a}
                  <button type="button" onClick={() => set('alergias', f.alergias.filter((x) => x !== a))} aria-label={`Quitar ${a}`}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={cn('flex gap-2 pt-1', onCancel ? 'justify-end' : '')}>
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">
            Cancelar
          </button>
        )}
        <button type="submit" disabled={isLoading}
          className={cn('py-2.5 px-5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors', !onCancel && 'w-full')}>
          {isLoading ? 'Guardando…' : submitLabel ?? (defaultValues ? 'Guardar cambios' : 'Crear paciente')}
        </button>
      </div>
    </form>
  )
}

'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { useCreatePatient } from '@/hooks/useData'
import { PatientForm } from '@/components/patients/PatientForm'

export default function NuevoPacientePage() {
  const router = useRouter()
  const create = useCreatePatient()

  const onSubmit = async (data: Record<string, unknown>) => {
    try {
      const p: any = await create.mutateAsync(data as any)
      toast.success('Paciente creado')
      router.push(p?.id ? `/dashboard/pacientes/${p.id}` : '/dashboard/pacientes')
    } catch (err: any) {
      const msg = err?.response?.data?.message
      toast.error(Array.isArray(msg) ? msg.join(' · ') : msg || 'Error al crear el paciente')
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/pacientes"
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Nuevo paciente</h1>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <PatientForm onSubmit={onSubmit} isLoading={create.isPending} submitLabel="Crear paciente" />
      </div>
    </div>
  )
}

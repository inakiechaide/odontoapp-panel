import { cn } from '@/lib/utils'

// Estado vacío que explica y lleva a la acción (en vez de solo "No hay…")
export function EmptyState({ icon: Icon, titulo, texto, accion, className }: {
  icon?: any; titulo: string; texto?: string; accion?: React.ReactNode; className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center text-center px-6 py-10', className)}>
      {Icon && <span className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-3"><Icon className="w-6 h-6" /></span>}
      <p className="font-semibold text-gray-900">{titulo}</p>
      {texto && <p className="text-sm text-gray-500 mt-1 max-w-sm">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  )
}

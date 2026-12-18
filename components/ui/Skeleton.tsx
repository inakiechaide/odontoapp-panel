import { cn } from '@/lib/utils'

// Formas grises animadas mientras carga (en lugar de "Cargando…")
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-gray-200/70', className)} />
}

export function SkeletonRows({ rows = 5, avatar = false, className }: { rows?: number; avatar?: boolean; className?: string }) {
  return (
    <div className={cn('divide-y divide-gray-100', className)} aria-busy="true" aria-label="Cargando">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          {avatar && <Skeleton className="w-9 h-9 rounded-full flex-shrink-0" />}
          <div className="flex-1 space-y-2">
            <Skeleton className={cn("h-3.5", ["w-3/4", "w-2/3", "w-4/5", "w-1/2"][i % 4])} />
            <Skeleton className={cn('h-3', ['w-1/3', 'w-1/2', 'w-2/5', 'w-1/4'][i % 4])} />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function SkeletonPage() {
  return (
    <div className="space-y-4 max-w-5xl" aria-busy="true" aria-label="Cargando">
      <div className="flex items-center gap-4">
        <Skeleton className="w-14 h-14 rounded-full" />
        <div className="flex-1 space-y-2"><Skeleton className="h-6 w-56" /><Skeleton className="h-4 w-80 max-w-full" /></div>
      </div>
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-28 lg:col-span-2" />
      </div>
    </div>
  )
}

export function SkeletonBlock({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('space-y-2.5 py-2', className)} aria-busy="true" aria-label="Cargando">
      {Array.from({ length: lines }).map((_, i) => <Skeleton key={i} className={cn('h-3.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />)}
    </div>
  )
}

import { Skeleton } from '@industria/ui'

export function LoadingState({ label = 'Loading workspace' }: { label?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="space-y-5">
      <span className="sr-only">{label}</span>
      <div className="space-y-2">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32" key={index} />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}

export function TableLoadingState({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading records" className="divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div className="grid grid-cols-[5rem_1fr_8rem] items-center gap-4 px-4 py-4" key={index}>
          <Skeleton className="h-4 w-14" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="ml-auto h-6 w-20" />
        </div>
      ))}
    </div>
  )
}

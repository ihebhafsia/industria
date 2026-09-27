import { cn } from '@industria/ui'

import type { ReactNode } from 'react'

export function FilterBar({
  children,
  className,
  resultLabel,
}: {
  children: ReactNode
  className?: string
  resultLabel?: string
}) {
  return (
    <div
      aria-label="Table filters"
      className={cn(
        'bg-card flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
      role="search"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        {children}
      </div>
      {resultLabel ? (
        <p
          aria-live="polite"
          className="text-muted-foreground shrink-0 font-mono text-[0.6875rem] tabular-nums"
        >
          {resultLabel}
        </p>
      ) : null}
    </div>
  )
}

'use client'

import { Button } from '@industria/ui'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export function ErrorState({
  description = 'The requested information could not be loaded. Your existing records have not been changed.',
  onRetry,
  title = 'Unable to load this view',
}: {
  description?: string | undefined
  onRetry?: () => void
  title?: string
}) {
  return (
    <div className="grid min-h-64 place-items-center px-6 py-12 text-center" role="alert">
      <div className="max-w-md">
        <div className="border-status-warning-border bg-status-warning-muted text-status-warning-foreground mx-auto grid size-11 place-items-center rounded-lg border">
          <AlertTriangle aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </div>
        <h2 className="mt-4 text-base font-semibold tracking-tight">{title}</h2>
        <p className="text-muted-foreground mt-2 text-sm leading-6">{description}</p>
        {onRetry ? (
          <Button className="mt-5" onClick={onRetry} variant="outline">
            <RotateCcw aria-hidden="true" className="size-4" />
            Try again
          </Button>
        ) : null}
      </div>
    </div>
  )
}

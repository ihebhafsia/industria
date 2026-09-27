'use client'

import { ErrorState } from '@/components/common/error-state'

export default function AppError({ reset }: { error: Error & { digest?: string }; reset(): void }) {
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
      <div className="bg-card rounded-xl border shadow-sm">
        <ErrorState
          description="The workspace encountered an unexpected rendering error. Factory records were not changed."
          onRetry={reset}
          title="Workspace interrupted"
        />
      </div>
    </div>
  )
}

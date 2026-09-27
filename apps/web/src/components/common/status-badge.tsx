import { Badge, cn } from '@industria/ui'

import type { AssetCriticality, OperationalStatus } from '@/lib/api/contracts'

import { criticalityPresentation, operationalStatusPresentation } from '@/lib/status'

export function StatusBadge({ status }: { status: OperationalStatus }) {
  const presentation = operationalStatusPresentation[status]

  return (
    <Badge className={cn('gap-1.5', presentation.className)} variant="outline">
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', presentation.dotClassName)} />
      {presentation.label}
    </Badge>
  )
}

export function CriticalityBadge({ criticality }: { criticality: AssetCriticality }) {
  const presentation = criticalityPresentation[criticality]

  return (
    <Badge className={presentation.className} variant="outline">
      {presentation.label}
    </Badge>
  )
}

import { cn } from '@industria/ui'

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface MetricCardProps {
  detail?: ReactNode
  icon: LucideIcon
  label: string
  tone?: 'default' | 'warning' | 'critical'
  value: ReactNode
}

const toneClassNames = {
  critical: 'bg-status-fault-muted text-status-fault-foreground',
  default: 'bg-accent text-accent-foreground',
  warning: 'bg-status-warning-muted text-status-warning-foreground',
} as const

export function MetricCard({
  detail,
  icon: Icon,
  label,
  tone = 'default',
  value,
}: MetricCardProps) {
  return (
    <article className="bg-card rounded-lg border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.025)] sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-xs font-medium">{label}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-[-0.035em] tabular-nums">
            {value}
          </p>
        </div>
        <div className={cn('grid size-9 place-items-center rounded-md', toneClassNames[tone])}>
          <Icon aria-hidden="true" className="size-[1.125rem]" strokeWidth={1.8} />
        </div>
      </div>
      {detail ? <div className="text-muted-foreground mt-3 text-xs leading-5">{detail}</div> : null}
    </article>
  )
}

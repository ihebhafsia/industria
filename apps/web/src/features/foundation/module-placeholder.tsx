import { Badge } from '@industria/ui'

import type { LucideIcon } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'
import { PageHeader } from '@/components/common/page-header'

export function ModulePlaceholder({
  description,
  icon,
  phase,
  title,
}: {
  description: string
  icon: LucideIcon
  phase: string
  title: string
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Badge className="border-border bg-background text-muted-foreground" variant="outline">
            {phase}
          </Badge>
        }
        description={description}
        eyebrow="Module boundary"
        title={title}
      />
      <section className="bg-card overflow-hidden rounded-lg border shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
        <EmptyState
          description="The application shell and navigation boundary are ready. Authoritative workflows and records will appear only in the module’s scheduled implementation phase."
          icon={icon}
          title={`${title} is intentionally not active`}
        />
        <div className="bg-muted/35 text-muted-foreground border-t px-5 py-3 text-center text-xs">
          No placeholder records or synthetic healthy states are being displayed.
        </div>
      </section>
    </div>
  )
}

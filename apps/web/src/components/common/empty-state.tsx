import { Button } from '@industria/ui'

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({
  action,
  description,
  icon: Icon,
  title,
}: {
  action?: ReactNode
  description: string
  icon: LucideIcon
  title: string
}) {
  return (
    <div className="grid min-h-64 place-items-center px-6 py-12 text-center">
      <div className="max-w-sm">
        <div className="bg-muted/65 text-muted-foreground mx-auto grid size-11 place-items-center rounded-lg border">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.7} />
        </div>
        <h2 className="mt-4 text-base font-semibold tracking-tight">{title}</h2>
        <p className="text-muted-foreground mt-2 text-sm leading-6">{description}</p>
        {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
      </div>
    </div>
  )
}

export function EmptyStateAction({ children, ...props }: Parameters<typeof Button>[0]) {
  return <Button {...props}>{children}</Button>
}

import { ExternalLink } from 'lucide-react'

import { referenceHref } from './ai-actions'

import type { AiReference } from '@industria/types'

export function References({
  onNavigate,
  references,
}: {
  onNavigate(href: string): void
  references: readonly AiReference[]
}) {
  if (references.length === 0) return null
  return (
    <div>
      <p className="text-muted-foreground mb-1.5 text-[0.625rem] font-semibold tracking-[0.12em] uppercase">
        References
      </p>
      <div className="flex flex-wrap gap-1.5">
        {references.map((reference) => {
          const href = referenceHref(reference.type, reference.id)
          return (
            <button
              className="bg-background hover:bg-accent inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[0.6875rem] font-semibold disabled:cursor-default"
              disabled={href === null}
              key={`${reference.type}:${reference.id}`}
              onClick={() => href && onNavigate(href)}
              type="button"
            >
              {reference.label}
              {href ? <ExternalLink aria-hidden="true" className="size-3" /> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

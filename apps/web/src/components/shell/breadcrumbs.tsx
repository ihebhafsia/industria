'use client'

import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { navigationByPath } from '@/lib/navigation'

function segmentLabel(segment: string, index: number): string {
  const path = `/${segment}`
  const navigationLabel = navigationByPath.get(path)?.label

  if (navigationLabel) {
    return navigationLabel
  }

  if (index === 1) {
    return 'Asset record'
  }

  return segment.replaceAll('-', ' ')
}

export function Breadcrumbs() {
  const pathname = usePathname()
  const segments = pathname.split('/').filter(Boolean)

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
        <li className="hidden sm:block">
          <Link
            className="hover:text-foreground focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            href="/overview"
          >
            Workspace
          </Link>
        </li>
        {segments.map((segment, index) => {
          const href = `/${segments.slice(0, index + 1).join('/')}`
          const isLast = index === segments.length - 1
          const label = segmentLabel(segment, index)

          return (
            <li className="flex min-w-0 items-center gap-1.5" key={href}>
              {(index > 0 || segments.length > 0) && (
                <ChevronRight aria-hidden="true" className="hidden size-3.5 shrink-0 sm:block" />
              )}
              {isLast ? (
                <span aria-current="page" className="text-foreground truncate font-medium">
                  {label}
                </span>
              ) : (
                <Link
                  className="hover:text-foreground focus-visible:ring-ring truncate rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                  href={href}
                >
                  {label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

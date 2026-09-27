'use client'

import { cn } from '@industria/ui'
import { Factory, Radio } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useFactoryScope } from '@/features/factory/queries'
import { primaryNavigation, secondaryNavigation } from '@/lib/navigation'

function isItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/overview' && pathname.startsWith(`${href}/`))
}

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { site } = useFactoryScope()

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      <div className="border-sidebar-border flex h-16 items-center gap-3 border-b px-5">
        <div className="grid size-8 place-items-center rounded-md border border-white/12 bg-white/[0.07]">
          <Factory aria-hidden="true" className="size-[1.125rem]" strokeWidth={1.8} />
        </div>
        <div className="min-w-0">
          <p className="text-[0.8125rem] font-semibold tracking-[0.15em]">INDUSTRIA</p>
          <p className="text-sidebar-muted truncate text-[0.6875rem]">Industrial operations</p>
        </div>
      </div>

      <div className="border-sidebar-border border-b px-4 py-4">
        <div className="border-sidebar-border rounded-md border bg-white/[0.035] px-3 py-2.5">
          <div className="text-sidebar-muted flex items-center gap-2 text-[0.6875rem] font-medium">
            <Radio aria-hidden="true" className="size-3.5 text-emerald-300" />
            ACTIVE SITE
          </div>
          <p className="mt-1 truncate text-xs font-medium">{site?.name ?? 'Loading site…'}</p>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <p className="text-sidebar-muted mb-2 px-2 font-mono text-[0.625rem] font-semibold tracking-[0.13em] uppercase">
          Operations
        </p>
        <ul className="space-y-0.5">
          {primaryNavigation.map((item) => {
            const active = isItemActive(pathname, item.href)
            const Icon = item.icon

            return (
              <li key={item.href}>
                <Link
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground flex h-9 items-center gap-3 rounded-md px-2.5 text-[0.8125rem] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-300/75',
                    active &&
                      'bg-sidebar-accent text-white shadow-[inset_2px_0_0_0_oklch(0.72_0.13_238)]',
                  )}
                  href={item.href}
                  {...(onNavigate ? { onClick: onNavigate } : {})}
                >
                  <Icon aria-hidden="true" className="size-[1.0625rem]" strokeWidth={1.75} />
                  {item.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <nav aria-label="Configuration" className="border-sidebar-border border-t px-3 py-3">
        {secondaryNavigation.map((item) => {
          const active = isItemActive(pathname, item.href)
          const Icon = item.icon

          return (
            <Link
              aria-current={active ? 'page' : undefined}
              className={cn(
                'text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground flex h-9 items-center gap-3 rounded-md px-2.5 text-[0.8125rem] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-300/75',
                active && 'bg-sidebar-accent text-white',
              )}
              href={item.href}
              key={item.href}
              {...(onNavigate ? { onClick: onNavigate } : {})}
            >
              <Icon aria-hidden="true" className="size-[1.0625rem]" strokeWidth={1.75} />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

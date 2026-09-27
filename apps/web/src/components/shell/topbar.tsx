'use client'

import { Button } from '@industria/ui'
import { Bell, ChevronsUpDown, Command, LogOut, Menu, Search } from 'lucide-react'
import Link from 'next/link'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Breadcrumbs } from '@/components/shell/breadcrumbs'
import { useAuth } from '@/features/auth/auth-provider'
import { useFactoryScope } from '@/features/factory/queries'

export function Topbar({
  onOpenCommand,
  onOpenMobileNavigation,
}: {
  onOpenCommand(): void
  onOpenMobileNavigation(): void
}) {
  const { logout, user } = useAuth()
  const { organization, site } = useFactoryScope()
  const initials = user?.displayName
    .split(/\s+/)
    .map((part) => part.at(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="bg-background/96 supports-[backdrop-filter]:bg-background/88 sticky top-0 z-30 flex h-16 items-center border-b px-4 backdrop-blur sm:px-6">
      <Button
        aria-label="Open navigation"
        className="mr-2 lg:hidden"
        onClick={onOpenMobileNavigation}
        size="icon"
        variant="ghost"
      >
        <Menu aria-hidden="true" className="size-5" />
      </Button>

      <div className="min-w-0 flex-1">
        <Breadcrumbs />
      </div>

      <div className="ml-4 flex items-center gap-1.5">
        <button
          className="bg-card text-muted-foreground hover:bg-muted/55 focus-visible:ring-ring hidden h-9 min-w-52 items-center gap-2 rounded-md border px-3 text-left text-xs shadow-xs outline-none focus-visible:ring-2 xl:flex"
          onClick={onOpenCommand}
          type="button"
        >
          <Search aria-hidden="true" className="size-3.5" />
          <span>Search workspace</span>
          <span className="bg-muted ml-auto flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[0.625rem]">
            <Command aria-hidden="true" className="size-2.5" />K
          </span>
        </button>

        <Button
          aria-label="Open command palette"
          className="xl:hidden"
          onClick={onOpenCommand}
          size="icon"
          variant="ghost"
        >
          <Search aria-hidden="true" className="size-4" />
        </Button>

        <Button aria-label="Open alerts" asChild size="icon" variant="ghost">
          <Link href="/alerts">
            <Bell aria-hidden="true" className="size-[1.125rem]" />
          </Link>
        </Button>

        <div className="bg-border mx-1 hidden h-6 w-px sm:block" />

        <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
          <div className="min-w-0 text-right">
            <p className="max-w-40 truncate text-xs font-medium">{site?.name ?? 'Loading site…'}</p>
            <p className="text-muted-foreground max-w-40 truncate text-[0.6875rem]">
              {organization?.name ?? 'INDUSTRIA'}
            </p>
          </div>
          <ChevronsUpDown aria-hidden="true" className="text-muted-foreground size-3.5" />
        </div>

        <ConfirmDialog
          confirmLabel="Sign out"
          description="This browser session will be revoked. You will need to sign in again to access factory data."
          onConfirm={() => void logout()}
          title="Sign out of INDUSTRIA?"
          trigger={
            <Button
              aria-label={`Account menu for ${user?.displayName ?? 'current user'}`}
              className="bg-sidebar text-sidebar-foreground hover:bg-sidebar-accent ml-1 rounded-full text-[0.6875rem] font-semibold"
              size="icon"
            >
              {initials || 'IN'}
            </Button>
          }
        />
        <span className="sr-only">
          <LogOut aria-hidden="true" />
        </span>
      </div>
    </header>
  )
}

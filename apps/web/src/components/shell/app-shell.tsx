'use client'

import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@industria/ui/components/sheet'
import { useCallback, useState, type ReactNode } from 'react'

import { AppSidebar } from '@/components/shell/app-sidebar'
import { CommandPalette } from '@/components/shell/command-palette'
import { Topbar } from '@/components/shell/topbar'
import { CopilotPanel } from '@/features/ai/copilot-panel'

export function AppShell({ children }: { children: ReactNode }) {
  const [commandOpen, setCommandOpen] = useState(false)
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const closeMobileNavigation = useCallback(() => setMobileNavigationOpen(false), [])

  return (
    <div className="bg-background min-h-svh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="border-sidebar-border sticky top-0 hidden h-svh border-r lg:block">
        <AppSidebar />
      </aside>

      <div className="min-w-0">
        <Topbar
          onOpenCommand={() => setCommandOpen(true)}
          onOpenMobileNavigation={() => setMobileNavigationOpen(true)}
        />
        <main className="min-h-[calc(100svh-4rem)]" id="main-content">
          {children}
        </main>
      </div>

      <Sheet onOpenChange={setMobileNavigationOpen} open={mobileNavigationOpen}>
        <SheetContent className="border-sidebar-border w-[17rem] p-0" side="left">
          <SheetTitle className="sr-only">INDUSTRIA navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Navigate between industrial operations workspaces.
          </SheetDescription>
          <AppSidebar onNavigate={closeMobileNavigation} />
        </SheetContent>
      </Sheet>

      <CommandPalette onOpenChange={setCommandOpen} open={commandOpen} />
      <CopilotPanel />
    </div>
  )
}

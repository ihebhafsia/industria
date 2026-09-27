'use client'

import { Button, Input } from '@industria/ui'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@industria/ui/components/dialog'
import { ArrowRight, Search, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { primaryNavigation, secondaryNavigation } from '@/lib/navigation'

export function CommandPalette({
  onOpenChange,
  open,
}: {
  onOpenChange(open: boolean): void
  open: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const items = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const allItems = [...primaryNavigation, ...secondaryNavigation]
    return normalizedQuery
      ? allItems.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
      : allItems
  }, [query])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange(!open)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onOpenChange, open])

  function navigate(href: string) {
    router.push(href)
    onOpenChange(false)
    setQuery('')
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Command palette</DialogTitle>
          <DialogDescription>Search and open an INDUSTRIA workspace.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 border-b px-4">
          <Search aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          <Input
            aria-label="Search workspaces"
            autoFocus
            className="h-12 border-0 px-0 shadow-none focus-visible:ring-0"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Go to a workspace…"
            value={query}
          />
          <DialogClose asChild>
            <Button aria-label="Close command palette" size="icon" variant="ghost">
              <X aria-hidden="true" className="size-4" />
            </Button>
          </DialogClose>
        </div>
        <div className="max-h-[22rem] overflow-y-auto p-2">
          {items.length > 0 ? (
            <div role="listbox">
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    className="hover:bg-muted focus-visible:bg-muted focus-visible:ring-ring flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-2"
                    key={item.href}
                    onClick={() => navigate(item.href)}
                    role="option"
                    type="button"
                  >
                    <span className="bg-background text-muted-foreground grid size-8 place-items-center rounded-md border">
                      <Icon aria-hidden="true" className="size-4" strokeWidth={1.8} />
                    </span>
                    <span className="font-medium">{item.label}</span>
                    <ArrowRight
                      aria-hidden="true"
                      className="text-muted-foreground ml-auto size-4"
                    />
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="text-muted-foreground px-3 py-10 text-center text-sm">
              No workspace matches “{query}”.
            </p>
          )}
        </div>
        <div className="bg-muted/55 text-muted-foreground flex items-center justify-between border-t px-4 py-2 text-[0.6875rem]">
          <span>Navigate INDUSTRIA</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

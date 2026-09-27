'use client'

import { Button } from '@industria/ui'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@industria/ui/components/sheet'
import { X } from 'lucide-react'

import type { ReactNode } from 'react'

export function DetailDrawer({
  children,
  description,
  onOpenChange,
  open,
  title,
}: {
  children: ReactNode
  description: string
  onOpenChange(open: boolean): void
  open: boolean
  title: string
}) {
  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent>
        <SheetHeader className="pr-14">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <SheetClose asChild>
          <Button
            aria-label="Close details"
            className="absolute top-4 right-4"
            size="icon"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </SheetClose>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </SheetContent>
    </Sheet>
  )
}

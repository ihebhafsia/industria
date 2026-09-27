'use client'

import { Dialog as SheetPrimitive } from 'radix-ui'

import { cn } from '../lib/cn'

import { DialogOverlay } from './dialog'

import type { ComponentProps } from 'react'

export const Sheet = SheetPrimitive.Root
export const SheetClose = SheetPrimitive.Close
export const SheetTrigger = SheetPrimitive.Trigger

export function SheetContent({
  className,
  children,
  side = 'right',
  ...props
}: ComponentProps<typeof SheetPrimitive.Content> & { side?: 'left' | 'right' }) {
  return (
    <SheetPrimitive.Portal>
      <DialogOverlay />
      <SheetPrimitive.Content
        className={cn(
          'bg-background fixed inset-y-0 z-50 flex h-full w-[min(28rem,92vw)] flex-col border shadow-2xl transition-transform duration-200 ease-out outline-none',
          side === 'right'
            ? 'right-0 border-l data-[state=closed]:translate-x-full data-[state=open]:translate-x-0'
            : 'left-0 border-r data-[state=closed]:-translate-x-full data-[state=open]:translate-x-0',
          className,
        )}
        data-slot="sheet-content"
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  )
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('grid gap-1.5 border-b px-6 py-5', className)}
      data-slot="sheet-header"
      {...props}
    />
  )
}

export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('mt-auto border-t px-6 py-4', className)}
      data-slot="sheet-footer"
      {...props}
    />
  )
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      className={cn('text-lg leading-none font-semibold tracking-tight', className)}
      data-slot="sheet-title"
      {...props}
    />
  )
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      className={cn('text-muted-foreground text-sm leading-6', className)}
      data-slot="sheet-description"
      {...props}
    />
  )
}

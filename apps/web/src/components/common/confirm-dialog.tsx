'use client'

import { Button, buttonVariants, cn } from '@industria/ui'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@industria/ui/components/alert-dialog'

import type { ReactNode } from 'react'

export function ConfirmDialog({
  confirmLabel = 'Confirm',
  description,
  onConfirm,
  onOpenChange,
  open,
  title,
  trigger,
}: {
  confirmLabel?: string
  description: string
  onConfirm(): void
  onOpenChange?(open: boolean): void
  open?: boolean
  title: string
  trigger?: ReactNode
}) {
  return (
    <AlertDialog
      {...(onOpenChange ? { onOpenChange } : {})}
      {...(open !== undefined ? { open } : {})}
    >
      {trigger ? <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger> : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={cn(buttonVariants({ variant: 'outline' }))}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button onClick={onConfirm} variant="destructive">
              {confirmLabel}
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

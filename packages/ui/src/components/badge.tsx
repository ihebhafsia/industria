import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '../lib/cn'

import type { ComponentProps } from 'react'

export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] leading-4 font-semibold tracking-[0.02em] whitespace-nowrap',
  {
    defaultVariants: { variant: 'default' },
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        outline: 'border-border bg-background text-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
      },
    },
  },
)

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ className, variant }))} data-slot="badge" {...props} />
}

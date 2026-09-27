import { Input, cn } from '@industria/ui'
import { Search as SearchIcon } from 'lucide-react'

import type { ComponentProps } from 'react'

export function Search({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <label className={cn('relative block w-full sm:max-w-xs', className)}>
      <span className="sr-only">Search</span>
      <SearchIcon
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        strokeWidth={1.8}
      />
      <Input className="pl-9" type="search" {...props} />
    </label>
  )
}

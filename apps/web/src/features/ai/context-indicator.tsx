import { Badge } from '@industria/ui'
import { Factory, Focus, MapPin } from 'lucide-react'

import type { AiInterfaceContext } from '@industria/types'

export function ContextIndicator({
  context,
  siteName,
}: {
  context: AiInterfaceContext
  siteName: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Copilot context">
      <Badge variant="outline">
        <Factory aria-hidden="true" className="size-3" /> {siteName}
      </Badge>
      {context.selectedAssetId ? (
        <Badge variant="outline">
          <Focus aria-hidden="true" className="size-3" /> Asset selected
        </Badge>
      ) : null}
      {context.selectedZoneId ? (
        <Badge variant="outline">
          <MapPin aria-hidden="true" className="size-3" /> Zone selected
        </Badge>
      ) : null}
      {context.twinMode ? <Badge variant="secondary">{context.twinMode} Twin</Badge> : null}
    </div>
  )
}

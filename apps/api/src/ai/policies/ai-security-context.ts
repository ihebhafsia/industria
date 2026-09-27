import type { AuthPrincipal } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type { AiInterfaceContext } from '@industria/types'

export interface AiSecurityContext {
  correlationId: string
  interfaceContext: AiInterfaceContext
  organizationId: string
  principal: AuthPrincipal
  siteId: string
  tenant: TenantContext
}

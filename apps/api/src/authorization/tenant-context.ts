import type { Permission } from './permission'
import type { Role } from '@prisma/client'

export interface TenantContext {
  allSites: boolean
  allowedSiteIds: readonly string[]
  membershipId: string
  organizationId: string
  permissions: readonly Permission[]
  roles: readonly Role[]
  userId: string
}

export function canAccessSite(context: TenantContext, siteId: string): boolean {
  return context.allSites || context.allowedSiteIds.includes(siteId)
}

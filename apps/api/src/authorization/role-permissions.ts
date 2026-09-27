import { Role } from '@prisma/client'

import { Permission } from './permission'

const readPermissions = [
  Permission.ALERT_READ,
  Permission.ALERT_RULE_READ,
  Permission.ORGANIZATION_READ,
  Permission.SITE_READ,
  Permission.ASSET_READ,
  Permission.ENERGY_READ,
  Permission.MAINTENANCE_READ,
  Permission.INSPECTION_READ,
  Permission.TELEMETRY_READ,
  Permission.INCIDENT_READ,
  Permission.AI_USE,
] as const

export const rolePermissions: Readonly<Record<Role, readonly Permission[]>> = {
  [Role.OWNER]: Object.values(Permission),
  [Role.PLANT_MANAGER]: [
    ...readPermissions,
    Permission.SITE_MANAGE,
    Permission.ASSET_CREATE,
    Permission.ASSET_UPDATE,
    Permission.ASSET_DELETE,
    Permission.MAINTENANCE_EXECUTE,
    Permission.MAINTENANCE_MANAGE,
    Permission.INSPECTION_EXECUTE,
    Permission.INSPECTION_MANAGE,
    Permission.INCIDENT_MANAGE,
    Permission.INCIDENT_RESPOND,
    Permission.ALERT_ACKNOWLEDGE,
    Permission.ALERT_RESOLVE,
    Permission.ALERT_RULE_MANAGE,
  ],
  [Role.MAINTENANCE_MANAGER]: [
    ...readPermissions,
    Permission.MAINTENANCE_EXECUTE,
    Permission.MAINTENANCE_MANAGE,
    Permission.ALERT_ACKNOWLEDGE,
    Permission.ALERT_RESOLVE,
    Permission.INCIDENT_RESPOND,
  ],
  [Role.TECHNICIAN]: [
    Permission.ALERT_ACKNOWLEDGE,
    Permission.ALERT_READ,
    Permission.ALERT_RULE_READ,
    Permission.ORGANIZATION_READ,
    Permission.SITE_READ,
    Permission.ASSET_READ,
    Permission.MAINTENANCE_EXECUTE,
    Permission.MAINTENANCE_READ,
    Permission.TELEMETRY_READ,
    Permission.INCIDENT_READ,
    Permission.INCIDENT_RESPOND,
  ],
  [Role.HSE_COMPLIANCE]: [
    ...readPermissions,
    Permission.INSPECTION_EXECUTE,
    Permission.INSPECTION_MANAGE,
    Permission.INCIDENT_RESPOND,
  ],
  [Role.VIEWER]: readPermissions,
}

export function permissionsForRoles(roles: readonly Role[]): Permission[] {
  return [...new Set(roles.flatMap((role) => rolePermissions[role]))].sort()
}

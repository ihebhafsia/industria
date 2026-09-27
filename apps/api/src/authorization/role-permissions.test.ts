import { Role } from '@prisma/client'
import { describe, expect, it } from 'vitest'

import { Permission } from './permission'
import { permissionsForRoles } from './role-permissions'

describe('role permission policy', () => {
  it('keeps Viewer permissions read-only', () => {
    const permissions = permissionsForRoles([Role.VIEWER])

    expect(permissions).toContain(Permission.ASSET_READ)
    expect(permissions).toContain(Permission.ENERGY_READ)
    expect(permissions).not.toContain(Permission.ASSET_CREATE)
    expect(permissions).not.toContain(Permission.ASSET_UPDATE)
    expect(permissions).not.toContain(Permission.ASSET_DELETE)
    expect(permissions).toContain(Permission.AI_USE)
  })

  it('grants operational asset mutations to Plant Manager without tenant governance', () => {
    const permissions = permissionsForRoles([Role.PLANT_MANAGER])

    expect(permissions).toEqual(
      expect.arrayContaining([
        Permission.ASSET_CREATE,
        Permission.ASSET_UPDATE,
        Permission.ASSET_DELETE,
        Permission.SITE_MANAGE,
      ]),
    )
    expect(permissions).not.toContain(Permission.ORGANIZATION_MANAGE)
    expect(permissions).not.toContain(Permission.USERS_MANAGE)
  })

  it('unions multiple roles without duplicate permission codes', () => {
    const permissions = permissionsForRoles([Role.MAINTENANCE_MANAGER, Role.HSE_COMPLIANCE])

    expect(permissions).toContain(Permission.MAINTENANCE_MANAGE)
    expect(permissions).toContain(Permission.INSPECTION_MANAGE)
    expect(permissions).toContain(Permission.INSPECTION_EXECUTE)
    expect(new Set(permissions).size).toBe(permissions.length)
  })

  it('keeps inspection execution separate from read-only access', () => {
    const hse = permissionsForRoles([Role.HSE_COMPLIANCE])
    const viewer = permissionsForRoles([Role.VIEWER])

    expect(hse).toContain(Permission.INSPECTION_EXECUTE)
    expect(hse).toContain(Permission.INSPECTION_MANAGE)
    expect(viewer).toContain(Permission.INSPECTION_READ)
    expect(viewer).not.toContain(Permission.INSPECTION_EXECUTE)
    expect(viewer).not.toContain(Permission.INSPECTION_MANAGE)
  })

  it('lets technicians execute assigned maintenance without managing plans or assignments', () => {
    const permissions = permissionsForRoles([Role.TECHNICIAN])

    expect(permissions).toContain(Permission.MAINTENANCE_READ)
    expect(permissions).toContain(Permission.MAINTENANCE_EXECUTE)
    expect(permissions).not.toContain(Permission.MAINTENANCE_MANAGE)
  })

  it('separates incident reading, response, and management authority', () => {
    const viewer = permissionsForRoles([Role.VIEWER])
    const technician = permissionsForRoles([Role.TECHNICIAN])
    const plantManager = permissionsForRoles([Role.PLANT_MANAGER])
    expect(viewer).toContain(Permission.INCIDENT_READ)
    expect(viewer).not.toContain(Permission.INCIDENT_RESPOND)
    expect(viewer).not.toContain(Permission.INCIDENT_MANAGE)
    expect(technician).toContain(Permission.INCIDENT_RESPOND)
    expect(technician).not.toContain(Permission.INCIDENT_MANAGE)
    expect(plantManager).toContain(Permission.INCIDENT_RESPOND)
    expect(plantManager).toContain(Permission.INCIDENT_MANAGE)
  })

  it('separates alert reading, acknowledgement, resolution, and rule management', () => {
    const viewer = permissionsForRoles([Role.VIEWER])
    const technician = permissionsForRoles([Role.TECHNICIAN])
    const maintenanceManager = permissionsForRoles([Role.MAINTENANCE_MANAGER])
    const plantManager = permissionsForRoles([Role.PLANT_MANAGER])

    expect(viewer).toContain(Permission.ALERT_READ)
    expect(viewer).toContain(Permission.ALERT_RULE_READ)
    expect(viewer).not.toContain(Permission.ALERT_ACKNOWLEDGE)
    expect(viewer).not.toContain(Permission.ALERT_RESOLVE)
    expect(viewer).not.toContain(Permission.ALERT_RULE_MANAGE)
    expect(technician).toContain(Permission.ALERT_ACKNOWLEDGE)
    expect(technician).not.toContain(Permission.ALERT_RESOLVE)
    expect(technician).not.toContain(Permission.ALERT_RULE_MANAGE)
    expect(maintenanceManager).toContain(Permission.ALERT_RESOLVE)
    expect(plantManager).toEqual(
      expect.arrayContaining([
        Permission.ALERT_ACKNOWLEDGE,
        Permission.ALERT_READ,
        Permission.ALERT_RESOLVE,
        Permission.ALERT_RULE_MANAGE,
      ]),
    )
  })
})

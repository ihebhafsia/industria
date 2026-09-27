import {
  MaintenancePlanStatus,
  MaintenanceScheduleType,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@prisma/client'
import { z } from 'zod'

import { paginationQuerySchema } from '../../common/pagination/cursor-pagination'

const timingSchema = z.enum(['DUE_SOON', 'OVERDUE'])

export const maintenancePlanListQuerySchema = paginationQuerySchema.extend({
  assetId: z.string().uuid().optional(),
  scheduleType: z.nativeEnum(MaintenanceScheduleType).optional(),
  status: z.nativeEnum(MaintenancePlanStatus).optional(),
  timing: timingSchema.optional(),
})

export const workOrderListQuerySchema = paginationQuerySchema.extend({
  assetId: z.string().uuid().optional(),
  assignedMembershipId: z.string().uuid().optional(),
  priority: z.nativeEnum(WorkOrderPriority).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  status: z.nativeEnum(WorkOrderStatus).optional(),
  timing: timingSchema.optional(),
})

export const maintenanceHistoryQuerySchema = paginationQuerySchema

export type MaintenanceHistoryQuery = z.output<typeof maintenanceHistoryQuerySchema>
export type MaintenancePlanListQuery = z.output<typeof maintenancePlanListQuerySchema>
export type WorkOrderListQuery = z.output<typeof workOrderListQuerySchema>

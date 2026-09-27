import { InspectionResult, InspectionStatus, InspectionTypeCategory } from '@prisma/client'
import { z } from 'zod'

import { paginationQuerySchema } from '../../common/pagination/cursor-pagination'

export const inspectionListQuerySchema = paginationQuerySchema.extend({
  assetId: z.string().uuid().optional(),
  category: z.nativeEnum(InspectionTypeCategory).optional(),
  result: z.nativeEnum(InspectionResult).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  status: z.nativeEnum(InspectionStatus).optional(),
})

export const inspectionTypeListQuerySchema = paginationQuerySchema.extend({
  category: z.nativeEnum(InspectionTypeCategory).optional(),
  search: z.string().trim().min(1).max(120).optional(),
})

export const inspectionHistoryQuerySchema = paginationQuerySchema

export type InspectionHistoryQuery = z.output<typeof inspectionHistoryQuerySchema>
export type InspectionListQuery = z.output<typeof inspectionListQuerySchema>
export type InspectionTypeListQuery = z.output<typeof inspectionTypeListQuerySchema>

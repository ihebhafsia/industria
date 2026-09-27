import { Criticality, OperationalStatus } from '@prisma/client'
import { z } from 'zod'

import { paginationQuerySchema } from '../../common/pagination/cursor-pagination'

export const assetListQuerySchema = paginationQuerySchema.extend({
  archived: z.enum(['exclude', 'include', 'only']).default('exclude'),
  assetTypeId: z.string().uuid().optional(),
  criticality: z.nativeEnum(Criticality).optional(),
  operationalStatus: z.nativeEnum(OperationalStatus).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  zoneId: z.string().uuid().optional(),
})

export const assetTypeListQuerySchema = paginationQuerySchema

export type AssetListQuery = z.output<typeof assetListQuerySchema>
export type AssetTypeListQuery = z.output<typeof assetTypeListQuerySchema>

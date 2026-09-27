import { Criticality, OperationalStatus } from '@prisma/client'
import { z } from 'zod'

const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[A-Z0-9][A-Z0-9_-]*$/, 'Use uppercase letters, digits, underscores, or hyphens.')
const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable().optional()
const boundedPosition = z.number().finite().min(-10_000).max(10_000)
const boundedRotation = z.number().finite().min(-100_000).max(100_000)
const boundedScale = z.number().finite().min(0.01).max(100)

export const twinTransformSchema = z
  .object({
    position: z.tuple([boundedPosition, boundedPosition, boundedPosition]),
    rotation: z.tuple([boundedRotation, boundedRotation, boundedRotation]),
    scale: z.tuple([boundedScale, boundedScale, boundedScale]),
  })
  .strict()

const twinBindingSchema = z
  .object({
    model3dId: optionalText(160),
    transform: twinTransformSchema,
  })
  .strict()

export const createAssetSchema = z
  .object({
    assetTypeId: z.string().uuid(),
    code: codeSchema,
    commissionedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    criticality: z.nativeEnum(Criticality).default(Criticality.MEDIUM),
    description: optionalText(5_000),
    manufacturer: optionalText(120),
    model: optionalText(120),
    name: z.string().trim().min(1).max(160),
    operationalStatus: z.nativeEnum(OperationalStatus).default(OperationalStatus.OFFLINE),
    serialNumber: optionalText(120),
    twinBinding: twinBindingSchema.optional(),
    zoneId: z.string().uuid(),
  })
  .strict()

export const updateAssetSchema = z
  .object({
    assetTypeId: z.string().uuid().optional(),
    code: codeSchema.optional(),
    commissionedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    criticality: z.nativeEnum(Criticality).optional(),
    description: optionalText(5_000),
    expectedVersion: z.number().int().positive(),
    manufacturer: optionalText(120),
    model: optionalText(120),
    name: z.string().trim().min(1).max(160).optional(),
    operationalStatus: z.nativeEnum(OperationalStatus).optional(),
    serialNumber: optionalText(120),
    zoneId: z.string().uuid().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).some((key) => key !== 'expectedVersion'), {
    message: 'At least one Asset field must be provided.',
  })

export const updateTwinTransformSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    transform: twinTransformSchema,
    zoneId: z.string().uuid(),
  })
  .strict()

export const archiveAssetSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict()

export type ArchiveAssetInput = z.output<typeof archiveAssetSchema>
export type CreateAssetInput = z.output<typeof createAssetSchema>
export type UpdateAssetInput = z.output<typeof updateAssetSchema>
export type UpdateTwinTransformInput = z.output<typeof updateTwinTransformSchema>

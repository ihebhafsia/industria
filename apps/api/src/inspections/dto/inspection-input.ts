import {
  ComplianceDocumentType,
  ComplianceVerificationStatus,
  InspectionFrequencyUnit,
  InspectionRecurrenceBasis,
  InspectionResult,
  InspectionTypeCategory,
} from '@prisma/client'
import { z } from 'zod'

const optionalText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable().optional()
const instant = z.iso.datetime({ offset: true })
const checklistDefinitionSchema = z
  .object({ label: z.string().trim().min(1).max(240), required: z.boolean().default(true) })
  .strict()
const checklistResultSchema = z
  .object({ completed: z.boolean(), id: z.string().uuid(), note: optionalText(1000) })
  .strict()

export const createInspectionTypeSchema = z
  .object({
    category: z.nativeEnum(InspectionTypeCategory),
    checklist: z.array(checklistDefinitionSchema).max(100).default([]),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9_-]{1,79}$/),
    description: optionalText(5000),
    dueSoonDays: z.number().int().min(0).max(36_500).default(30),
    evidenceRequired: z.boolean().default(false),
    frequencyUnit: z.nativeEnum(InspectionFrequencyUnit),
    frequencyValue: z.number().int().min(1).max(36_500),
    name: z.string().trim().min(1).max(160),
    recurrenceBasis: z
      .nativeEnum(InspectionRecurrenceBasis)
      .default(InspectionRecurrenceBasis.COMPLETION_DATE),
    regulatoryBasis: optionalText(5000),
    warningDays: z.number().int().min(1).max(36_500).default(60),
  })
  .strict()
  .refine((value) => value.warningDays > value.dueSoonDays, {
    message: 'warningDays must be greater than dueSoonDays.',
    path: ['warningDays'],
  })

export const scheduleInspectionSchema = z
  .object({
    assetId: z.string().uuid(),
    dueAt: instant,
    inspectionTypeId: z.string().uuid(),
    scheduledAt: instant.nullable().optional(),
  })
  .strict()

export const recordInspectionSchema = z
  .object({
    checklist: z.array(checklistResultSchema).max(100).default([]),
    completedAt: instant.optional(),
    expectedVersion: z.number().int().positive(),
    observations: optionalText(10_000),
    result: z.nativeEnum(InspectionResult),
  })
  .strict()

const complianceMetadataShape = {
  documentType: z.nativeEnum(ComplianceDocumentType),
  effectiveAt: instant.nullable().optional(),
  expiresAt: instant.nullable().optional(),
  inspectionId: z.string().uuid(),
  issuedAt: instant.nullable().optional(),
  issuer: optionalText(200),
  referenceNumber: optionalText(120),
  title: z.string().trim().min(1).max(200),
}

function validDateRange(value: {
  effectiveAt?: string | null | undefined
  expiresAt?: string | null | undefined
}) {
  return !value.effectiveAt || !value.expiresAt || value.expiresAt > value.effectiveAt
}

export const createComplianceReferenceSchema = z
  .object({
    ...complianceMetadataShape,
    externalUrl: z.url({ protocol: /^https?$/ }).max(2048),
  })
  .strict()
  .refine(validDateRange, {
    message: 'expiresAt must be after effectiveAt.',
    path: ['expiresAt'],
  })

export const initiateComplianceUploadSchema = z
  .object({
    ...complianceMetadataShape,
    fileName: z.string().trim().min(1).max(255),
    mediaType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
    sha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
    sizeBytes: z
      .number()
      .int()
      .min(1)
      .max(25 * 1024 * 1024),
  })
  .strict()
  .refine(validDateRange, {
    message: 'expiresAt must be after effectiveAt.',
    path: ['expiresAt'],
  })

export const finalizeComplianceUploadSchema = z
  .object({ expectedVersion: z.number().int().positive() })
  .strict()

export const verifyComplianceDocumentSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    verificationStatus: z.enum([
      ComplianceVerificationStatus.VERIFIED,
      ComplianceVerificationStatus.REJECTED,
    ]),
  })
  .strict()

export type CreateComplianceReferenceInput = z.output<typeof createComplianceReferenceSchema>
export type CreateInspectionTypeInput = z.output<typeof createInspectionTypeSchema>
export type FinalizeComplianceUploadInput = z.output<typeof finalizeComplianceUploadSchema>
export type InitiateComplianceUploadInput = z.output<typeof initiateComplianceUploadSchema>
export type RecordInspectionInput = z.output<typeof recordInspectionSchema>
export type ScheduleInspectionInput = z.output<typeof scheduleInspectionSchema>
export type VerifyComplianceDocumentInput = z.output<typeof verifyComplianceDocumentSchema>

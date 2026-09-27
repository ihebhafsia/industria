import {
  AI_DATA_STATUSES,
  AI_OPEN_PAGES,
  AI_REFERENCE_TYPES,
  AI_TOOL_EXECUTION_STATUSES,
  AI_TWIN_MODES,
} from '@industria/types'
import { z } from 'zod'

const uuidSchema = z.string().uuid()

export const aiDataStatusSchema = z.enum(AI_DATA_STATUSES)
export const aiTwinModeSchema = z.enum(AI_TWIN_MODES)
export const aiReferenceSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    label: z.string().trim().min(1).max(160),
    type: z.enum(AI_REFERENCE_TYPES),
  })
  .strict()

export const aiUiActionSchema = z.discriminatedUnion('type', [
  z.object({ assetId: uuidSchema, type: z.literal('FOCUS_ASSET') }).strict(),
  z
    .object({ assetIds: z.array(uuidSchema).min(1).max(20), type: z.literal('HIGHLIGHT_ASSETS') })
    .strict(),
  z.object({ assetId: uuidSchema, type: z.literal('OPEN_ASSET') }).strict(),
  z.object({ alertId: uuidSchema, type: z.literal('OPEN_ALERT') }).strict(),
  z.object({ incidentId: uuidSchema, type: z.literal('OPEN_INCIDENT') }).strict(),
  z.object({ workOrderId: uuidSchema, type: z.literal('OPEN_WORK_ORDER') }).strict(),
  z.object({ page: z.enum(AI_OPEN_PAGES), type: z.literal('OPEN_PAGE') }).strict(),
  z.object({ mode: aiTwinModeSchema, type: z.literal('CHANGE_TWIN_MODE') }).strict(),
  z
    .object({
      assetIds: z.array(uuidSchema).max(20).optional(),
      type: z.literal('SET_TWIN_FILTER'),
      zoneId: uuidSchema.optional(),
    })
    .strict()
    .refine((value) => value.zoneId !== undefined || (value.assetIds?.length ?? 0) > 0, {
      message: 'SET_TWIN_FILTER requires a Zone or at least one Asset.',
    }),
  z.object({ incidentId: uuidSchema, type: z.literal('START_INCIDENT_REPLAY') }).strict(),
])

export const aiProviderResponseSchema = z
  .object({
    dataStatus: aiDataStatusSchema,
    message: z.string().trim().min(1).max(8_000),
    references: z.array(aiReferenceSchema).max(30).default([]),
    suggestedQuestions: z.array(z.string().trim().min(1).max(180)).max(6).default([]),
    uiActions: z.array(aiUiActionSchema).max(10).default([]),
  })
  .strict()

export const aiCopilotResponseSchema = aiProviderResponseSchema.extend({
  metadata: z
    .object({
      generatedAt: z.iso.datetime({ offset: true }),
      model: z.string().trim().min(1).max(200).nullable(),
      provider: z.string().trim().min(1).max(80),
      requestId: uuidSchema,
      toolNames: z.array(z.string().trim().min(1).max(100)).max(40),
    })
    .strict(),
})

export const aiInterfaceContextSchema = z
  .object({
    currentPage: z.string().trim().min(1).max(160).optional(),
    openIncidentId: uuidSchema.optional(),
    selectedAssetId: uuidSchema.optional(),
    selectedZoneId: uuidSchema.optional(),
    twinMode: aiTwinModeSchema.optional(),
  })
  .strict()

export const aiSendMessageSchema = z
  .object({
    context: aiInterfaceContextSchema.default({}),
    conversationId: uuidSchema.optional(),
    message: z.string().trim().min(1).max(2_000),
  })
  .strict()

export const aiConversationListQuerySchema = z
  .object({ limit: z.coerce.number().int().min(1).max(30).default(20) })
  .strict()

export const aiToolExecutionSchema = z
  .object({
    activity: z.string().trim().min(1).max(160),
    durationMs: z.number().int().nonnegative(),
    name: z.string().trim().min(1).max(100),
    status: z.enum(AI_TOOL_EXECUTION_STATUSES),
  })
  .strict()

export type AiConversationListQueryInput = z.output<typeof aiConversationListQuerySchema>
export type AiProviderResponseInput = z.output<typeof aiProviderResponseSchema>
export type AiSendMessageInput = z.output<typeof aiSendMessageSchema>

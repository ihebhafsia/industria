import { aiDataStatusSchema, aiReferenceSchema } from '@industria/validation'
import { z } from 'zod'

export const aiToolResultSchema = z
  .object({
    data: z.unknown().optional(),
    dataStatus: aiDataStatusSchema,
    error: z
      .object({ code: z.string().min(1).max(80), message: z.string().min(1).max(500) })
      .strict()
      .optional(),
    ok: z.boolean(),
    references: z.array(aiReferenceSchema).max(30),
  })
  .strict()

export type AiToolResult = z.output<typeof aiToolResultSchema>

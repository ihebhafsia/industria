import { z } from 'zod'

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(320)
    .transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(1_024),
})

export type LoginInput = z.infer<typeof loginSchema>

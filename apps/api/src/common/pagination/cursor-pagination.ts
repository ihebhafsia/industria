import { BadRequestException } from '@nestjs/common'
import { z } from 'zod'

const cursorSchema = z
  .object({
    createdAt: z.iso.datetime({ offset: true }),
    id: z.string().uuid(),
    scope: z.string().min(1).max(1024),
    version: z.literal(1),
  })
  .strict()

export const paginationQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(1024).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict()

export type PaginationQuery = z.output<typeof paginationQuerySchema>

export interface CursorPosition {
  createdAt: Date
  id: string
}

interface CursorRow {
  createdAt: Date
  id: string
}

export interface CursorPage<T> {
  data: T[]
  page: {
    hasMore: boolean
    limit: number
    nextCursor: string | null
  }
}

export function decodeCursor(
  cursor: string | undefined,
  scope: string,
): CursorPosition | undefined {
  if (cursor === undefined) {
    return undefined
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
    const result = cursorSchema.parse(parsed)

    if (result.scope !== scope) {
      throw new Error('Cursor scope does not match the current collection.')
    }

    return { createdAt: new Date(result.createdAt), id: result.id }
  } catch {
    throw new BadRequestException({
      code: 'PAGINATION_CURSOR_INVALID',
      message: 'The pagination cursor is invalid or unsupported.',
    })
  }
}

export function toCursorPage<T extends CursorRow>(
  rows: T[],
  limit: number,
  scope: string,
): CursorPage<T> {
  const hasMore = rows.length > limit
  const data = hasMore ? rows.slice(0, limit) : rows
  const last = data.at(-1)

  return {
    data,
    page: {
      hasMore,
      limit,
      nextCursor: hasMore && last ? encodeCursor(last, scope) : null,
    },
  }
}

function encodeCursor(row: CursorRow, scope: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: row.createdAt.toISOString(), id: row.id, scope, version: 1 }),
  ).toString('base64url')
}

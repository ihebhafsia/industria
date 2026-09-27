import { BadRequestException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'

import { decodeCursor, toCursorPage } from './cursor-pagination'

describe('cursor pagination', () => {
  it('creates a validated cursor for a following page', () => {
    const first = {
      createdAt: new Date('2026-08-13T10:00:00.000Z'),
      id: '10000000-0000-4000-8000-000000000001',
    }
    const second = {
      createdAt: new Date('2026-08-13T10:01:00.000Z'),
      id: '10000000-0000-4000-8000-000000000002',
    }
    const scope = 'organizations/org-a/sites'
    const page = toCursorPage([first, second], 1, scope)

    expect(page.page).toMatchObject({ hasMore: true, limit: 1 })
    expect(decodeCursor(page.page.nextCursor ?? undefined, scope)).toEqual(first)
  })

  it('rejects malformed cursors with a stable application code', () => {
    expect(() => decodeCursor('not-a-valid-cursor', 'scope')).toThrow(BadRequestException)

    try {
      decodeCursor('not-a-valid-cursor', 'scope')
    } catch (error: unknown) {
      expect((error as BadRequestException).getResponse()).toMatchObject({
        code: 'PAGINATION_CURSOR_INVALID',
      })
    }
  })

  it('rejects a valid cursor reused for a different tenant collection', () => {
    const rows = [
      {
        createdAt: new Date('2026-08-13T10:00:00.000Z'),
        id: '10000000-0000-4000-8000-000000000001',
      },
      {
        createdAt: new Date('2026-08-13T10:01:00.000Z'),
        id: '10000000-0000-4000-8000-000000000002',
      },
    ]
    const cursor = toCursorPage(rows, 1, 'organizations/org-a/sites').page.nextCursor

    expect(() => decodeCursor(cursor ?? undefined, 'organizations/org-b/sites')).toThrow(
      BadRequestException,
    )
  })
})

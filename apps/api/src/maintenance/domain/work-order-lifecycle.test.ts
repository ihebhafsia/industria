import { describe, expect, it } from 'vitest'

import {
  canTransitionWorkOrder,
  incompleteRequiredChecklistItems,
  isActiveWorkOrderStatus,
} from './work-order-lifecycle'

describe('work-order lifecycle', () => {
  it('allows the controlled execution path and rejects terminal reopening', () => {
    expect(canTransitionWorkOrder('OPEN', 'PLANNED')).toBe(true)
    expect(canTransitionWorkOrder('PLANNED', 'IN_PROGRESS')).toBe(true)
    expect(canTransitionWorkOrder('IN_PROGRESS', 'BLOCKED')).toBe(true)
    expect(canTransitionWorkOrder('BLOCKED', 'IN_PROGRESS')).toBe(true)
    expect(canTransitionWorkOrder('IN_PROGRESS', 'COMPLETED')).toBe(true)
    expect(canTransitionWorkOrder('COMPLETED', 'OPEN')).toBe(false)
    expect(canTransitionWorkOrder('CANCELLED', 'OPEN')).toBe(false)
  })

  it('requires only required checklist items for completion', () => {
    expect(
      incompleteRequiredChecklistItems([
        { completed: false, required: true },
        { completed: false, required: false },
      ]),
    ).toBe(1)
    expect(
      incompleteRequiredChecklistItems([
        { completed: true, required: true },
        { completed: false, required: false },
      ]),
    ).toBe(0)
  })

  it('recognizes active statuses used by generation and projections', () => {
    expect(isActiveWorkOrderStatus('BLOCKED')).toBe(true)
    expect(isActiveWorkOrderStatus('COMPLETED')).toBe(false)
    expect(isActiveWorkOrderStatus('CANCELLED')).toBe(false)
  })
})

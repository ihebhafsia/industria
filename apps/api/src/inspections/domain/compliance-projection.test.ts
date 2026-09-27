import { describe, expect, it } from 'vitest'

import { deriveComplianceProjection } from './compliance-projection'

const now = new Date('2026-08-14T12:00:00.000Z')

describe('compliance projection', () => {
  it('keeps deadline and outcome independent', () => {
    const projection = deriveComplianceProjection({
      documents: [],
      inspections: [
        {
          completedAt: new Date('2026-08-01T10:00:00.000Z'),
          deadlineCategory: 'SAFE',
          daysRemaining: 200,
          dueAt: new Date('2026-08-01T10:00:00.000Z'),
          evidenceRequired: false,
          result: 'NON_COMPLIANT',
          status: 'COMPLETED',
        },
        {
          completedAt: null,
          deadlineCategory: 'SAFE',
          daysRemaining: 300,
          dueAt: new Date('2027-06-10T10:00:00.000Z'),
          evidenceRequired: false,
          result: null,
          status: 'SCHEDULED',
        },
      ],
      now,
    })
    expect(projection).toMatchObject({ condition: 'NON_COMPLIANT', deadlineCategory: 'SAFE' })
  })

  it('does not claim compliance when required verified evidence is missing', () => {
    const projection = deriveComplianceProjection({
      documents: [],
      inspections: [
        {
          completedAt: new Date('2026-08-01T10:00:00.000Z'),
          deadlineCategory: 'SAFE',
          daysRemaining: 200,
          dueAt: new Date('2026-08-01T10:00:00.000Z'),
          evidenceRequired: true,
          result: 'COMPLIANT',
          status: 'COMPLETED',
        },
      ],
      now,
    })
    expect(projection.condition).toBe('NON_COMPLIANT')
  })
})

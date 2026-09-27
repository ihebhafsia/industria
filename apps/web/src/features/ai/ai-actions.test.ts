import { describe, expect, it } from 'vitest'

import { actionHref, validatedActions } from './ai-actions'

const ASSET_ID = '11111111-1111-4111-8111-111111111111'
const INCIDENT_ID = '22222222-2222-4222-8222-222222222222'

describe('Copilot UI action boundary', () => {
  it('combines validated Twin mode and highlight actions into a typed route', () => {
    const href = actionHref(
      [
        { mode: 'COMPLIANCE', type: 'CHANGE_TWIN_MODE' },
        { assetIds: [ASSET_ID], type: 'HIGHLIGHT_ASSETS' },
      ],
      '/overview',
      new URLSearchParams(),
    )
    expect(href).toBe(`/twin?mode=COMPLIANCE&highlight=${ASSET_ID}`)
  })

  it('routes incident replay without executing arbitrary model code', () => {
    expect(
      actionHref(
        [{ incidentId: INCIDENT_ID, type: 'START_INCIDENT_REPLAY' }],
        '/incidents',
        new URLSearchParams(),
      ),
    ).toBe(`/twin?mode=REPLAY&incident=${INCIDENT_ID}`)
  })

  it('rejects the full action set when an unknown or malformed action is present', () => {
    const actions = validatedActions({
      dataStatus: 'RECENT',
      message: 'Unsafe response.',
      metadata: {
        generatedAt: '2026-08-22T12:00:00.000Z',
        model: 'mock',
        provider: 'mock',
        requestId: '33333333-3333-4333-8333-333333333333',
        toolNames: [],
      },
      references: [],
      suggestedQuestions: [],
      uiActions: [{ code: 'window.location="https://example.invalid"', type: 'RUN_JAVASCRIPT' }],
    })
    expect(actions).toEqual([])
  })
})

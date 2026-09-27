import { describe, expect, it } from 'vitest'

import { aiCopilotResponseSchema, aiUiActionSchema } from './ai'

const ID = '11111111-1111-4111-8111-111111111111'

describe('AI structured contracts', () => {
  it('accepts only strict, typed spatial actions', () => {
    expect(aiUiActionSchema.safeParse({ assetId: ID, type: 'FOCUS_ASSET' }).success).toBe(true)
    expect(
      aiUiActionSchema.safeParse({ assetId: ID, script: 'window.open()', type: 'FOCUS_ASSET' })
        .success,
    ).toBe(false)
    expect(aiUiActionSchema.safeParse({ type: 'RUN_JAVASCRIPT' }).success).toBe(false)
    expect(aiUiActionSchema.safeParse({ mode: 'UNSAFE', type: 'CHANGE_TWIN_MODE' }).success).toBe(
      false,
    )
  })

  it('rejects partial or malformed structured responses before actions can execute', () => {
    expect(
      aiCopilotResponseSchema.safeParse({
        dataStatus: 'LIVE',
        message: 'Partial streamed fragment',
        metadata: {
          generatedAt: '2026-08-22T12:00:00.000Z',
          model: 'mock',
          provider: 'mock',
          requestId: '33333333-3333-4333-8333-333333333333',
          toolNames: [],
        },
        references: [],
        suggestedQuestions: [],
        uiActions: [{ type: 'FOCUS_ASSET' }],
      }).success,
    ).toBe(false)
  })
})

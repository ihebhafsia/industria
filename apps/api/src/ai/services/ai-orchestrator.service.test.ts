import { describe, expect, it, vi } from 'vitest'

import { MockAiProvider } from '../providers/mock-ai.provider'

import { AiOrchestratorService } from './ai-orchestrator.service'
import { AiResponseValidatorService } from './ai-response-validator.service'

import type { AiSecurityContext } from '../policies/ai-security-context'
import type { AiProvider } from '../providers/ai-provider'
import type { AiCopilotResponse } from '@industria/types'

describe('AiOrchestratorService', () => {
  it('uses a deterministic provider and persists a structured assistant response', async () => {
    const provider = new MockAiProvider({
      dataStatus: 'RECENT',
      message: 'No overdue maintenance was found in the authorized Site.',
      references: [],
      suggestedQuestions: ['Check active alerts?'],
      uiActions: [{ mode: 'MAINTENANCE', type: 'CHANGE_TWIN_MODE' }],
    })
    const harness = createHarness(provider)
    const result = await harness.service.sendMessage(
      { context: { currentPage: '/overview' }, message: 'What needs maintenance?' },
      context(),
    )
    expect(result.message.response).toMatchObject({
      dataStatus: 'RECENT',
      message: 'No overdue maintenance was found in the authorized Site.',
      metadata: { provider: 'mock' },
    })
    expect(harness.conversations.appendAssistant).toHaveBeenCalledOnce()
    expect(harness.audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ai.request.completed' }),
    )
  })

  it('isolates provider failure and returns the safe unavailable response', async () => {
    const provider = new MockAiProvider() as AiProvider
    vi.spyOn(provider, 'generateStructured').mockRejectedValue(new Error('offline'))
    const harness = createHarness(provider)
    const result = await harness.service.sendMessage(
      { context: {}, message: 'Give me factory status.' },
      context(),
    )
    expect(result.message.response).toMatchObject({
      dataStatus: 'UNAVAILABLE',
      uiActions: [],
    })
    expect(result.message.content).toContain('core operational modules remain available')
    expect(harness.metrics.recordProviderError).toHaveBeenCalledOnce()
  })
})

function createHarness(provider: AiProvider) {
  const conversations = {
    appendAssistant: vi.fn(
      async (_context: unknown, _conversationId: string, response: AiCopilotResponse) => ({
        content: response.message,
        createdAt: response.metadata.generatedAt,
        id: '44444444-4444-4444-8444-444444444444',
        response,
        role: 'ASSISTANT' as const,
      }),
    ),
    beginUserTurn: vi
      .fn()
      .mockResolvedValue({ conversation: { id: '55555555-5555-4555-8555-555555555555' } }),
    promptHistory: vi.fn().mockResolvedValue('No earlier conversation.'),
  }
  const audit = { recordSafely: vi.fn().mockResolvedValue(undefined) }
  const metrics = {
    recordInvalidOutput: vi.fn(),
    recordProviderError: vi.fn(),
    recordRequest: vi.fn(),
  }
  const service = new AiOrchestratorService(
    audit as never,
    conversations as never,
    { getOrThrow: vi.fn().mockReturnValue(30_000) } as never,
    metrics as never,
    { current: () => provider } as never,
    new AiResponseValidatorService(),
    { createSession: () => ({ executions: [], results: [], tools: {} }) } as never,
  )
  return { audit, conversations, metrics, service }
}

function context(): AiSecurityContext {
  return {
    correlationId: '33333333-3333-4333-8333-333333333333',
    interfaceContext: {},
    organizationId: '11111111-1111-4111-8111-111111111111',
    principal: { jwtId: 'jwt', sessionId: 'session', userId: 'user' },
    siteId: '22222222-2222-4222-8222-222222222222',
    tenant: {
      allSites: false,
      allowedSiteIds: ['22222222-2222-4222-8222-222222222222'],
      membershipId: 'membership',
      organizationId: '11111111-1111-4111-8111-111111111111',
      permissions: [],
      roles: [],
      userId: 'user',
    },
  }
}

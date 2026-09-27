import { ForbiddenException, NotFoundException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { AiConversationService } from './ai-conversation.service'

import type { AiSecurityContext } from '../policies/ai-security-context'

describe('AiConversationService scope policy', () => {
  it('rejects a cross-tenant organization before querying conversations', async () => {
    const repository = { listConversations: vi.fn() }
    const sites = { getById: vi.fn() }
    const service = new AiConversationService(repository as never, sites as never)
    await expect(
      service.list(context({ organizationId: 'other-organization' }), 20),
    ).rejects.toBeInstanceOf(NotFoundException)
    expect(repository.listConversations).not.toHaveBeenCalled()
  })

  it('propagates an unauthorized-site denial before reading tenant conversation data', async () => {
    const repository = { listConversations: vi.fn() }
    const sites = { getById: vi.fn().mockRejectedValue(new ForbiddenException()) }
    const service = new AiConversationService(repository as never, sites as never)
    await expect(service.list(context(), 20)).rejects.toBeInstanceOf(ForbiddenException)
    expect(repository.listConversations).not.toHaveBeenCalled()
  })
})

function context(overrides: Partial<AiSecurityContext> = {}): AiSecurityContext {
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
    ...overrides,
  }
}

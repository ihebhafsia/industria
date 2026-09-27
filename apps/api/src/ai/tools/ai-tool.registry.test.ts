import { NotFoundException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { Permission } from '../../authorization/permission'

import { AiToolRegistry } from './ai-tool.registry'

import type { AiSecurityContext } from '../policies/ai-security-context'
import type { AiToolResult } from '../schemas/ai-tool-result'

describe('AiToolRegistry security boundary', () => {
  it('defines the complete read-only Phase 15 catalog', () => {
    const registry = createRegistry()
    expect(registry.catalog()).toHaveLength(29)
    expect(registry.catalog().every(({ timeoutMs }) => timeoutMs === 5000)).toBe(true)
  })

  it('denies a tool when the authenticated role lacks its domain permission', async () => {
    const assets = { getById: vi.fn(), list: vi.fn() }
    const registry = createRegistry(assets)
    const result = await execute(registry, 'getAsset', { asset: 'C01' }, context([]))
    expect(result).toMatchObject({ error: { code: 'PERMISSION_DENIED' }, ok: false })
    expect(assets.list).not.toHaveBeenCalled()
  })

  it('rejects provider-manipulated security arguments through the strict input schema', async () => {
    const assets = { getById: vi.fn(), list: vi.fn() }
    const registry = createRegistry(assets)
    const result = await execute(
      registry,
      'getAsset',
      { asset: 'C01', organizationId: 'other-company' },
      context([Permission.ASSET_READ]),
    )
    expect(result).toMatchObject({ error: { code: 'INVALID_TOOL_INPUT' }, ok: false })
    expect(assets.list).not.toHaveBeenCalled()
  })

  it('returns NOT_FOUND for a hallucinated Asset code without fabricating a record', async () => {
    const assets = { getById: vi.fn(), list: vi.fn().mockResolvedValue({ data: [] }) }
    const registry = createRegistry(assets)
    const result = await execute(
      registry,
      'getAsset',
      { asset: 'C99' },
      context([Permission.ASSET_READ]),
    )
    expect(result).toMatchObject({ error: { code: 'NOT_FOUND' }, ok: false, references: [] })
  })

  it('keeps same-code results site scoped even if a provider tries an ambiguous lookup', async () => {
    const assets = {
      getById: vi.fn(),
      list: vi.fn().mockResolvedValue({
        data: [{ code: 'OTHER', id: '99999999-9999-4999-8999-999999999999', siteId: 'other-site' }],
      }),
    }
    const registry = createRegistry(assets)
    const result = await execute(
      registry,
      'getAsset',
      { asset: 'C01' },
      context([Permission.ASSET_READ]),
    )
    expect(result.error?.code).toBe('NOT_FOUND')
  })

  it('does not leak inspection evidence through the composite health tool without inspection.read', async () => {
    const asset = {
      code: 'C01',
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Compressor C01',
      siteId: '22222222-2222-4222-8222-222222222222',
    }
    const assets = { getById: vi.fn(), list: vi.fn().mockResolvedValue({ data: [asset] }) }
    const inspections = { twinSummary: vi.fn() }
    const registry = createRegistry(assets, { inspections })
    const result = await execute(
      registry,
      'getAssetHealth',
      { asset: 'C01' },
      context([Permission.ASSET_READ]),
    )
    expect(inspections.twinSummary).not.toHaveBeenCalled()
    expect(result).toMatchObject({ data: { compliance: null }, dataStatus: 'PARTIAL', ok: true })
  })
})

function createRegistry(
  assets: object = {},
  overrides: { inspections?: object } = {},
): AiToolRegistry {
  const inert = {}
  const audit = { recordSafely: vi.fn().mockResolvedValue(undefined) }
  const config = { getOrThrow: vi.fn().mockReturnValue(5000) }
  const metrics = { recordTool: vi.fn() }
  return new AiToolRegistry(
    inert as never,
    assets as never,
    audit as never,
    config as never,
    inert as never,
    inert as never,
    (overrides.inspections ?? inert) as never,
    inert as never,
    metrics as never,
    inert as never,
    inert as never,
    inert as never,
    inert as never,
  )
}

async function execute(
  registry: AiToolRegistry,
  name: string,
  input: unknown,
  security: AiSecurityContext,
): Promise<AiToolResult> {
  const selected = registry.createSession(security).tools[name]
  if (!selected?.execute) throw new NotFoundException()
  const invoke = selected.execute as (value: unknown, options: never) => Promise<AiToolResult>
  return invoke(input, {} as never)
}

function context(permissions: AiSecurityContext['tenant']['permissions']): AiSecurityContext {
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
      permissions,
      roles: [],
      userId: 'user',
    },
  }
}

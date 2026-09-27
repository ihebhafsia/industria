import { ConfigService } from '@nestjs/config'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OpenRouterAiProvider } from './openrouter-ai.provider'

import type { ApiEnvironment } from '@industria/validation'

describe('OpenRouterAiProvider', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reports a configured key as available without exposing it', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const provider = new OpenRouterAiProvider(config())

    await expect(provider.isAvailable()).resolves.toBe(true)
    expect(provider.model).toBe('openai/test-model')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://openrouter.ai/api/v1/key',
      expect.objectContaining({
        headers: { Authorization: 'Bearer sk-or-v1-test-key' },
      }),
    )
  })

  it('stays unavailable when credentials are incomplete', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const provider = new OpenRouterAiProvider(config({ OPENROUTER_API_KEY: undefined }))

    await expect(provider.isAvailable()).resolves.toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

function config(overrides: Partial<ApiEnvironment> = {}): ConfigService<ApiEnvironment> {
  const values: Partial<ApiEnvironment> = {
    OPENROUTER_API_KEY: 'sk-or-v1-test-key',
    OPENROUTER_BASE_URL: 'https://openrouter.ai/api/v1',
    OPENROUTER_MODEL: 'openai/test-model',
    ...overrides,
  }
  return {
    get(key: keyof ApiEnvironment) {
      return values[key]
    },
    getOrThrow(key: keyof ApiEnvironment) {
      const value = values[key]
      if (value === undefined) throw new Error(`Missing ${key}`)
      return value
    },
  } as ConfigService<ApiEnvironment>
}

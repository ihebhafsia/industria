import { ConfigService } from '@nestjs/config'
import { describe, expect, it } from 'vitest'

import { OllamaAiProvider } from './ollama-ai.provider'

const runOllama = process.env.RUN_OLLAMA_TEST === 'true'

describe('Ollama provider contract', () => {
  it.skipIf(!runOllama)(
    'reports the explicitly configured local provider as available',
    async () => {
      const provider = new OllamaAiProvider(
        new ConfigService({
          OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434',
          OLLAMA_MODEL: process.env.OLLAMA_MODEL,
        }),
      )
      expect(provider.model).toBeTruthy()
      await expect(provider.isAvailable()).resolves.toBe(true)
    },
  )
})

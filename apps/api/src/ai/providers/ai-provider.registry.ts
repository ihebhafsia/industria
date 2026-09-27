import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { OllamaAiProvider } from './ollama-ai.provider'
import { OpenRouterAiProvider } from './openrouter-ai.provider'

import type { AiProvider } from './ai-provider'
import type { ApiEnvironment } from '@industria/validation'

@Injectable()
export class AiProviderRegistry {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<ApiEnvironment>,
    @Inject(OllamaAiProvider) private readonly ollama: OllamaAiProvider,
    @Inject(OpenRouterAiProvider) private readonly openRouter: OpenRouterAiProvider,
  ) {}

  current(): AiProvider {
    const provider = this.config.getOrThrow('AI_PROVIDER', { infer: true })
    if (provider === 'ollama') return this.ollama
    if (provider === 'openrouter') return this.openRouter
    throw new Error(`Unsupported AI provider: ${String(provider)}`)
  }
}

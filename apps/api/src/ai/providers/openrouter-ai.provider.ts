import { aiProviderResponseSchema } from '@industria/validation'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import {
  type AiProvider,
  type AiProviderGeneration,
  type AiProviderRequest,
  AiProviderUnavailableError,
} from './ai-provider'
import { loadAiSdk } from './ai-sdk-loader.cjs'

import type { ApiEnvironment } from '@industria/validation'

@Injectable()
export class OpenRouterAiProvider implements AiProvider {
  readonly model: string | null
  readonly name = 'openrouter'
  private readonly apiKey: string | null
  private readonly baseUrl: string

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.apiKey = config.get('OPENROUTER_API_KEY', { infer: true }) ?? null
    this.baseUrl = config.getOrThrow('OPENROUTER_BASE_URL', { infer: true }).replace(/\/$/, '')
    this.model = config.get('OPENROUTER_MODEL', { infer: true }) ?? null
  }

  async generate(request: AiProviderRequest): Promise<string> {
    const agent = await this.agent(request)
    const result = await agent.generate({ prompt: request.prompt, timeout: request.timeoutMs })
    return result.text
  }

  async generateStructured(request: AiProviderRequest): Promise<AiProviderGeneration> {
    const model = this.requireModel()
    const { ai } = await loadAiSdk()
    const { isStepCount, Output, ToolLoopAgent } = ai
    const agent = new ToolLoopAgent({
      instructions: request.instructions,
      maxOutputTokens: 2_000,
      model: await this.languageModel(),
      output: Output.object({ schema: aiProviderResponseSchema }),
      stopWhen: isStepCount(10),
      tools: request.tools,
    })
    const result = await agent.generate({
      prompt: request.prompt,
      timeout: { stepMs: Math.min(request.timeoutMs, 15_000), totalMs: request.timeoutMs },
    })
    return { model, output: result.output, provider: this.name }
  }

  async isAvailable(): Promise<boolean> {
    if (this.apiKey === null || this.model === null) return false
    try {
      const response = await fetch(`${this.baseUrl}/key`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(5_000),
      })
      return response.ok
    } catch {
      return false
    }
  }

  async stream(request: AiProviderRequest): Promise<AsyncIterable<string>> {
    const agent = await this.agent(request)
    const result = await agent.stream({
      prompt: request.prompt,
      timeout: { stepMs: Math.min(request.timeoutMs, 15_000), totalMs: request.timeoutMs },
    })
    return result.textStream
  }

  private async agent(request: AiProviderRequest) {
    const { ai } = await loadAiSdk()
    const { isStepCount, ToolLoopAgent } = ai
    return new ToolLoopAgent({
      instructions: request.instructions,
      maxOutputTokens: 2_000,
      model: await this.languageModel(),
      stopWhen: isStepCount(10),
      tools: request.tools,
    })
  }

  private async languageModel() {
    const model = this.requireModel()
    const apiKey = this.requireApiKey()
    const { compatible } = await loadAiSdk()
    const provider = compatible.createOpenAICompatible({
      apiKey,
      baseURL: this.baseUrl,
      headers: { 'X-OpenRouter-Title': 'INDUSTRIA' },
      includeUsage: true,
      name: this.name,
      supportsStructuredOutputs: true,
    })
    return provider(model)
  }

  private requireApiKey(): string {
    if (this.apiKey === null) {
      throw new AiProviderUnavailableError('OPENROUTER_API_KEY is not configured.')
    }
    return this.apiKey
  }

  private requireModel(): string {
    if (this.model === null) {
      throw new AiProviderUnavailableError('OPENROUTER_MODEL is not configured.')
    }
    return this.model
  }
}

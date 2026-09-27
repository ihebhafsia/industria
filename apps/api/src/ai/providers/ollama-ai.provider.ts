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
export class OllamaAiProvider implements AiProvider {
  readonly model: string | null
  readonly name = 'ollama'
  private readonly baseUrl: string

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.baseUrl = config.getOrThrow('OLLAMA_BASE_URL', { infer: true }).replace(/\/$/, '')
    this.model = config.get('OLLAMA_MODEL', { infer: true }) ?? null
  }

  async generate(request: AiProviderRequest): Promise<string> {
    const agent = await this.agent(request)
    const result = await agent.generate({ prompt: request.prompt, timeout: request.timeoutMs })
    return result.text
  }

  async generateStructured(request: AiProviderRequest): Promise<AiProviderGeneration> {
    const model = this.requireModel()
    const { ai, compatible } = await loadAiSdk()
    const { isStepCount, Output, ToolLoopAgent } = ai
    const { createOpenAICompatible } = compatible
    const provider = createOpenAICompatible({
      baseURL: this.openAiBaseUrl(),
      includeUsage: true,
      name: this.name,
      supportsStructuredOutputs: true,
    })
    const agent = new ToolLoopAgent({
      instructions: request.instructions,
      maxOutputTokens: 2_000,
      model: provider(model),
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
    if (this.model === null) return false
    try {
      const response = await fetch(`${this.nativeBaseUrl()}/api/tags`, {
        signal: AbortSignal.timeout(1_500),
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
    const model = this.requireModel()
    const { ai, compatible } = await loadAiSdk()
    const { isStepCount, ToolLoopAgent } = ai
    const { createOpenAICompatible } = compatible
    const provider = createOpenAICompatible({
      baseURL: this.openAiBaseUrl(),
      includeUsage: true,
      name: this.name,
      supportsStructuredOutputs: true,
    })
    return new ToolLoopAgent({
      instructions: request.instructions,
      maxOutputTokens: 2_000,
      model: provider(model),
      stopWhen: isStepCount(10),
      tools: request.tools,
    })
  }

  private nativeBaseUrl(): string {
    return this.baseUrl.endsWith('/v1') ? this.baseUrl.slice(0, -3) : this.baseUrl
  }

  private openAiBaseUrl(): string {
    return this.baseUrl.endsWith('/v1') ? this.baseUrl : `${this.baseUrl}/v1`
  }

  private requireModel(): string {
    if (this.model === null) {
      throw new AiProviderUnavailableError('OLLAMA_MODEL is not configured.')
    }
    return this.model
  }
}

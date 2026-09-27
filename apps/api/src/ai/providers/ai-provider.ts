import type { AiProviderResponseInput } from '@industria/validation'
import type { ToolSet } from 'ai'

export interface AiProviderRequest {
  instructions: string
  prompt: string
  timeoutMs: number
  tools: ToolSet
}

export interface AiProviderGeneration {
  model: string
  output: AiProviderResponseInput
  provider: string
}

export interface AiProvider {
  readonly model: string | null
  readonly name: string
  generate(request: AiProviderRequest): Promise<string>
  generateStructured(request: AiProviderRequest): Promise<AiProviderGeneration>
  isAvailable(): Promise<boolean>
  stream(request: AiProviderRequest): Promise<AsyncIterable<string>>
}

export class AiProviderUnavailableError extends Error {
  constructor(message = 'AI provider is unavailable.') {
    super(message)
    this.name = 'AiProviderUnavailableError'
  }
}

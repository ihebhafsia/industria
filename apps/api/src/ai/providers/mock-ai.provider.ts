import type { AiProvider, AiProviderGeneration } from './ai-provider'
import type { AiProviderResponseInput } from '@industria/validation'

export class MockAiProvider implements AiProvider {
  readonly model = 'deterministic-test-model'
  readonly name = 'mock'

  constructor(
    private readonly response: AiProviderResponseInput = {
      dataStatus: 'RECENT',
      message: 'Deterministic industrial Copilot response.',
      references: [],
      suggestedQuestions: [],
      uiActions: [],
    },
  ) {}

  async generate(): Promise<string> {
    return this.response.message
  }

  async generateStructured(): Promise<AiProviderGeneration> {
    return { model: this.model, output: this.response, provider: this.name }
  }

  async isAvailable(): Promise<boolean> {
    return true
  }

  async stream(): Promise<AsyncIterable<string>> {
    const message = this.response.message
    return (async function* streamMessage() {
      yield message
    })()
  }
}

import { Injectable } from '@nestjs/common'

@Injectable()
export class AiMetricsService {
  private invalidOutputs = 0
  private providerErrors = 0
  private requestDurationMs = 0
  private requests = 0
  private toolCalls = 0
  private toolErrors = 0

  recordInvalidOutput(): void {
    this.invalidOutputs += 1
  }

  recordProviderError(): void {
    this.providerErrors += 1
  }

  recordRequest(durationMs: number): void {
    this.requests += 1
    this.requestDurationMs += Math.max(0, Math.round(durationMs))
  }

  recordTool(error: boolean): void {
    this.toolCalls += 1
    if (error) this.toolErrors += 1
  }

  snapshot() {
    return {
      ai_invalid_outputs_total: this.invalidOutputs,
      ai_provider_errors: this.providerErrors,
      ai_request_duration: this.requestDurationMs,
      ai_requests_total: this.requests,
      ai_tool_calls_total: this.toolCalls,
      ai_tool_errors_total: this.toolErrors,
    }
  }
}

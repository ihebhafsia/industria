import { aiProviderResponseSchema } from '@industria/validation'
import { Injectable } from '@nestjs/common'

import type { AiToolResult } from '../schemas/ai-tool-result'
import type {
  AiCopilotResponse,
  AiDataStatus,
  AiReference,
  AiResponseMetadata,
  AiUiAction,
} from '@industria/types'
import type { AiProviderResponseInput } from '@industria/validation'

@Injectable()
export class AiResponseValidatorService {
  validate(
    candidate: AiProviderResponseInput,
    toolResults: readonly AiToolResult[],
    metadata: AiResponseMetadata,
  ): AiCopilotResponse {
    const parsed = aiProviderResponseSchema.parse(candidate)
    const successful = toolResults.filter(({ ok }) => ok)
    const allowedReferences = uniqueReferences(successful.flatMap(({ references }) => references))
    const allowedKeys = new Set(allowedReferences.map(referenceKey))
    const references = uniqueReferences(
      parsed.references.filter((reference) => allowedKeys.has(referenceKey(reference))),
    )
    const uiActions = uniqueActions(
      parsed.uiActions.filter((action) => actionUsesAllowedTargets(action, allowedReferences)),
    )

    return {
      dataStatus: deriveDataStatus(parsed.dataStatus, toolResults),
      message: parsed.message,
      metadata,
      references,
      suggestedQuestions: [...new Set(parsed.suggestedQuestions)].slice(0, 6),
      uiActions,
    }
  }
}

function deriveDataStatus(
  proposed: AiDataStatus,
  toolResults: readonly AiToolResult[],
): AiDataStatus {
  if (toolResults.length === 0) return proposed
  const successful = toolResults.filter(({ ok }) => ok)
  if (successful.length === 0) return 'UNAVAILABLE'
  if (successful.length !== toolResults.length) return 'PARTIAL'
  const statuses = new Set(successful.map(({ dataStatus }) => dataStatus))
  if (statuses.has('PARTIAL')) return 'PARTIAL'
  if (statuses.has('UNAVAILABLE')) return statuses.size === 1 ? 'UNAVAILABLE' : 'PARTIAL'
  if (statuses.has('SIMULATED')) return 'SIMULATED'
  if (statuses.has('HISTORICAL')) return statuses.size === 1 ? 'HISTORICAL' : 'RECENT'
  if (statuses.has('RECENT')) return 'RECENT'
  return 'LIVE'
}

function actionUsesAllowedTargets(action: AiUiAction, references: readonly AiReference[]): boolean {
  const has = (type: AiReference['type'], id: string) =>
    references.some((reference) => reference.type === type && reference.id === id)

  switch (action.type) {
    case 'FOCUS_ASSET':
    case 'OPEN_ASSET':
      return has('ASSET', action.assetId)
    case 'HIGHLIGHT_ASSETS':
      return action.assetIds.every((assetId) => has('ASSET', assetId))
    case 'OPEN_ALERT':
      return has('ALERT', action.alertId)
    case 'OPEN_INCIDENT':
    case 'START_INCIDENT_REPLAY':
      return has('INCIDENT', action.incidentId)
    case 'OPEN_WORK_ORDER':
      return has('WORK_ORDER', action.workOrderId)
    case 'SET_TWIN_FILTER':
      return (
        (action.zoneId === undefined || has('ZONE', action.zoneId)) &&
        (action.assetIds === undefined || action.assetIds.every((assetId) => has('ASSET', assetId)))
      )
    case 'CHANGE_TWIN_MODE':
    case 'OPEN_PAGE':
      return true
  }
}

function referenceKey(reference: AiReference): string {
  return `${reference.type}:${reference.id}`
}

function uniqueReferences(references: readonly AiReference[]): AiReference[] {
  return [...new Map(references.map((reference) => [referenceKey(reference), reference])).values()]
}

function uniqueActions(actions: readonly AiUiAction[]): AiUiAction[] {
  return [...new Map(actions.map((action) => [JSON.stringify(action), action])).values()]
}

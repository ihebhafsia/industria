import { aiCopilotResponseSchema } from '@industria/validation'

import type { AiUiAction } from '@industria/types'

export function validatedActions(response: unknown): AiUiAction[] {
  const parsed = aiCopilotResponseSchema.safeParse(response)
  return parsed.success ? parsed.data.uiActions : []
}

export function actionHref(
  actions: readonly AiUiAction[],
  currentPath: string,
  currentSearch: URLSearchParams,
): string | null {
  let directHref: string | null = null
  let twinTouched = false
  let twinMode = currentPath === '/twin' ? (currentSearch.get('mode') ?? 'NORMAL') : 'NORMAL'
  let assetId: string | null = null
  let incidentId: string | null = null
  let zoneId: string | null = null
  let highlighted: string[] = []

  for (const action of actions) {
    switch (action.type) {
      case 'FOCUS_ASSET':
        assetId = action.assetId
        twinTouched = true
        break
      case 'HIGHLIGHT_ASSETS':
        highlighted = action.assetIds
        twinTouched = true
        break
      case 'CHANGE_TWIN_MODE':
        twinMode = action.mode
        twinTouched = true
        break
      case 'SET_TWIN_FILTER':
        highlighted = action.assetIds ?? highlighted
        zoneId = action.zoneId ?? zoneId
        twinTouched = true
        break
      case 'START_INCIDENT_REPLAY':
        incidentId = action.incidentId
        twinMode = 'REPLAY'
        twinTouched = true
        break
      case 'OPEN_ASSET':
        directHref = `/assets/${action.assetId}`
        break
      case 'OPEN_ALERT':
        directHref = `/alerts?alert=${action.alertId}`
        break
      case 'OPEN_INCIDENT':
        directHref = `/incidents?incident=${action.incidentId}`
        break
      case 'OPEN_WORK_ORDER':
        directHref = `/maintenance?workOrder=${action.workOrderId}`
        break
      case 'OPEN_PAGE':
        directHref = action.page
        break
    }
  }

  if (!twinTouched) return directHref
  const parameters = new URLSearchParams({ mode: twinMode })
  if (assetId) parameters.set('asset', assetId)
  if (incidentId) parameters.set('incident', incidentId)
  if (zoneId) parameters.set('zone', zoneId)
  if (highlighted.length > 0) parameters.set('highlight', highlighted.join(','))
  return `/twin?${parameters.toString()}`
}

export function referenceHref(type: string, id: string): string | null {
  switch (type) {
    case 'ASSET':
      return `/assets/${id}`
    case 'ALERT':
      return `/alerts?alert=${id}`
    case 'INCIDENT':
      return `/incidents?incident=${id}`
    case 'WORK_ORDER':
      return `/maintenance?workOrder=${id}`
    case 'INSPECTION':
      return `/inspections?inspection=${id}`
    case 'ENERGY':
      return '/energy'
    case 'ZONE':
      return `/twin?mode=NORMAL&zone=${id}`
    default:
      return null
  }
}

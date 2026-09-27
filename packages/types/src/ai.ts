export const AI_DATA_STATUSES = [
  'LIVE',
  'RECENT',
  'HISTORICAL',
  'SIMULATED',
  'PARTIAL',
  'UNAVAILABLE',
] as const

export const AI_REFERENCE_TYPES = [
  'SITE',
  'ZONE',
  'ASSET',
  'SENSOR',
  'MAINTENANCE_PLAN',
  'WORK_ORDER',
  'INSPECTION',
  'ALERT',
  'INCIDENT',
  'ENERGY',
] as const

export const AI_UI_ACTION_TYPES = [
  'FOCUS_ASSET',
  'HIGHLIGHT_ASSETS',
  'OPEN_ASSET',
  'OPEN_ALERT',
  'OPEN_INCIDENT',
  'OPEN_WORK_ORDER',
  'OPEN_PAGE',
  'CHANGE_TWIN_MODE',
  'SET_TWIN_FILTER',
  'START_INCIDENT_REPLAY',
] as const

export const AI_TWIN_MODES = [
  'NORMAL',
  'MAINTENANCE',
  'COMPLIANCE',
  'ALERTS',
  'LIVE',
  'ENERGY',
  'INCIDENT',
  'REPLAY',
] as const

export const AI_OPEN_PAGES = [
  '/overview',
  '/assets',
  '/maintenance',
  '/inspections',
  '/alerts',
  '/incidents',
  '/energy',
  '/twin',
] as const

export const AI_TOOL_EXECUTION_STATUSES = ['SUCCESS', 'ERROR', 'DENIED', 'TIMEOUT'] as const

export type AiDataStatus = (typeof AI_DATA_STATUSES)[number]
export type AiReferenceType = (typeof AI_REFERENCE_TYPES)[number]
export type AiTwinMode = (typeof AI_TWIN_MODES)[number]
export type AiOpenPage = (typeof AI_OPEN_PAGES)[number]
export type AiToolExecutionStatus = (typeof AI_TOOL_EXECUTION_STATUSES)[number]

export interface AiReference {
  id: string
  label: string
  type: AiReferenceType
}

export type AiUiAction =
  | { assetId: string; type: 'FOCUS_ASSET' }
  | { assetIds: string[]; type: 'HIGHLIGHT_ASSETS' }
  | { assetId: string; type: 'OPEN_ASSET' }
  | { alertId: string; type: 'OPEN_ALERT' }
  | { incidentId: string; type: 'OPEN_INCIDENT' }
  | { workOrderId: string; type: 'OPEN_WORK_ORDER' }
  | { page: AiOpenPage; type: 'OPEN_PAGE' }
  | { mode: AiTwinMode; type: 'CHANGE_TWIN_MODE' }
  | {
      assetIds?: string[] | undefined
      type: 'SET_TWIN_FILTER'
      zoneId?: string | undefined
    }
  | { incidentId: string; type: 'START_INCIDENT_REPLAY' }

export interface AiResponseMetadata {
  generatedAt: string
  model: string | null
  provider: string
  requestId: string
  toolNames: string[]
}

export interface AiCopilotResponse {
  dataStatus: AiDataStatus
  message: string
  metadata: AiResponseMetadata
  references: AiReference[]
  suggestedQuestions: string[]
  uiActions: AiUiAction[]
}

export interface AiInterfaceContext {
  currentPage?: string | undefined
  openIncidentId?: string | undefined
  selectedAssetId?: string | undefined
  selectedZoneId?: string | undefined
  twinMode?: AiTwinMode | undefined
}

export interface AiConversationSummary {
  createdAt: string
  id: string
  siteId: string
  title: string
  updatedAt: string
}

export interface AiConversationMessage {
  content: string
  createdAt: string
  id: string
  response: AiCopilotResponse | null
  role: 'USER' | 'ASSISTANT'
}

export interface AiToolExecution {
  activity: string
  durationMs: number
  name: string
  status: AiToolExecutionStatus
}

export interface AiSendMessageResult {
  conversationId: string
  message: AiConversationMessage
  toolExecutions: AiToolExecution[]
}

export interface AiProviderStatus {
  available: boolean
  model: string | null
  provider: string
}

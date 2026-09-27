import type { IncidentStatus } from '@prisma/client'

const TRANSITIONS: Readonly<Record<IncidentStatus, readonly IncidentStatus[]>> = {
  INVESTIGATING: ['MITIGATED'],
  MITIGATED: ['RESOLVED'],
  OPEN: ['INVESTIGATING'],
  RESOLVED: [],
}

export function canTransitionIncident(from: IncidentStatus, to: IncidentStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export function isActiveIncidentStatus(status: IncidentStatus): boolean {
  return status !== 'RESOLVED'
}

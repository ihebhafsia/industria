import type { InspectionDeadlineCategory } from './inspection-schedule'
import type { ComplianceVerificationStatus, InspectionResult } from '@prisma/client'

export type ComplianceCondition =
  | 'NOT_APPLICABLE'
  | 'COMPLIANT'
  | 'COMPLIANT_WITH_OBSERVATION'
  | 'NON_COMPLIANT'
  | 'TO_SCHEDULE'
  | 'OUT_OF_SERVICE'

export interface ComplianceProjection {
  condition: ComplianceCondition
  deadlineCategory: InspectionDeadlineCategory | null
  daysRemaining: number | null
  documentCount: number
  expiredDocumentCount: number
  lastInspectionAt: string | null
  latestResult: InspectionResult | null
  nextInspectionAt: string | null
  reason: string
}

interface ProjectionDocument {
  expiresAt: Date | null
  status: 'AVAILABLE' | 'FAILED' | 'PENDING'
  verificationStatus: ComplianceVerificationStatus
}

interface ProjectionInspection {
  completedAt: Date | null
  deadlineCategory: InspectionDeadlineCategory
  daysRemaining: number
  dueAt: Date
  evidenceRequired: boolean
  result: InspectionResult | null
  status: 'CANCELLED' | 'COMPLETED' | 'SCHEDULED'
}

function latestCompleted(inspections: readonly ProjectionInspection[]) {
  return inspections
    .filter(
      (inspection): inspection is ProjectionInspection & { completedAt: Date } =>
        inspection.status === 'COMPLETED' && inspection.completedAt !== null,
    )
    .reduce<(ProjectionInspection & { completedAt: Date }) | null>(
      (latest, inspection) =>
        latest === null || inspection.completedAt > latest.completedAt ? inspection : latest,
      null,
    )
}

export function deriveComplianceProjection({
  documents,
  inspections,
  now,
}: {
  documents: readonly ProjectionDocument[]
  inspections: readonly ProjectionInspection[]
  now: Date
}): ComplianceProjection {
  const relevant = inspections.filter(({ status }) => status !== 'CANCELLED')
  if (relevant.length === 0) {
    return {
      condition: 'NOT_APPLICABLE',
      deadlineCategory: null,
      daysRemaining: null,
      documentCount: documents.length,
      expiredDocumentCount: 0,
      lastInspectionAt: null,
      latestResult: null,
      nextInspectionAt: null,
      reason: 'No inspection requirement is scheduled for this Asset.',
    }
  }

  const completed = latestCompleted(relevant)
  const scheduled = relevant
    .filter(({ status }) => status === 'SCHEDULED')
    .reduce<ProjectionInspection | null>(
      (next, inspection) => (next === null || inspection.dueAt < next.dueAt ? inspection : next),
      null,
    )
  const expiredDocumentCount = documents.filter(
    ({ expiresAt, status, verificationStatus }) =>
      status === 'AVAILABLE' &&
      verificationStatus === 'VERIFIED' &&
      expiresAt !== null &&
      expiresAt < now,
  ).length
  const validEvidence = documents.some(
    ({ expiresAt, status, verificationStatus }) =>
      status === 'AVAILABLE' &&
      verificationStatus === 'VERIFIED' &&
      (expiresAt === null || expiresAt >= now),
  )
  const evidenceMissing =
    relevant.some(({ evidenceRequired }) => evidenceRequired) && !validEvidence

  const result = completed?.result ?? null
  let condition: ComplianceCondition = 'COMPLIANT'
  if (result === 'OUT_OF_SERVICE') condition = 'OUT_OF_SERVICE'
  else if (result === 'NON_COMPLIANT' || evidenceMissing) condition = 'NON_COMPLIANT'
  else if (result === 'TO_SCHEDULE') condition = 'TO_SCHEDULE'
  else if (result === 'COMPLIANT_WITH_OBSERVATION') condition = 'COMPLIANT_WITH_OBSERVATION'

  const reason =
    condition === 'OUT_OF_SERVICE'
      ? 'The latest recorded inspection requires the Asset to remain out of service.'
      : condition === 'NON_COMPLIANT' && evidenceMissing
        ? 'Required verified compliance evidence is missing or expired.'
        : condition === 'NON_COMPLIANT'
          ? 'A recorded result or compliance document is non-compliant.'
          : condition === 'TO_SCHEDULE'
            ? 'The recorded outcome requires another inspection to be scheduled.'
            : scheduled?.deadlineCategory === 'OVERDUE'
              ? 'The next inspection deadline has passed.'
              : scheduled
                ? `The next inspection is ${scheduled.deadlineCategory.toLocaleLowerCase().replace('_', ' ')}.`
                : 'Inspection history exists but no future inspection is scheduled.'

  return {
    condition,
    deadlineCategory: scheduled?.deadlineCategory ?? null,
    daysRemaining: scheduled?.daysRemaining ?? null,
    documentCount: documents.length,
    expiredDocumentCount,
    lastInspectionAt: completed?.completedAt.toISOString() ?? null,
    latestResult: completed?.result ?? null,
    nextInspectionAt: scheduled?.dueAt.toISOString() ?? null,
    reason,
  }
}

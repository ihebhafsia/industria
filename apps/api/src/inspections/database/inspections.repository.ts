import { Inject, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { decodeCursor, toCursorPage } from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

import type {
  CreateComplianceReferenceInput,
  CreateInspectionTypeInput,
  InitiateComplianceUploadInput,
  RecordInspectionInput,
  ScheduleInspectionInput,
  VerifyComplianceDocumentInput,
} from '../dto/inspection-input'
import type { InspectionListQuery, InspectionTypeListQuery } from '../dto/inspection-query'

export interface InspectionChecklistItem {
  completed: boolean
  id: string
  label: string
  note: string | null
  required: boolean
}

const inspectionTypeSelect = {
  category: true,
  checklistTemplate: true,
  code: true,
  createdAt: true,
  description: true,
  dueSoonDays: true,
  evidenceRequired: true,
  frequencyUnit: true,
  frequencyValue: true,
  id: true,
  name: true,
  organizationId: true,
  recurrenceBasis: true,
  regulatoryBasis: true,
  status: true,
  updatedAt: true,
  version: true,
  warningDays: true,
} as const

const complianceDocumentSelect = {
  createdAt: true,
  documentType: true,
  documentVersion: {
    select: {
      externalUrl: true,
      id: true,
      mediaType: true,
      originalFilename: true,
      source: true,
      status: true,
    },
  },
  effectiveAt: true,
  expiresAt: true,
  id: true,
  inspectionId: true,
  issuedAt: true,
  issuer: true,
  referenceNumber: true,
  updatedAt: true,
  verificationStatus: true,
  version: true,
} as const

const inspectionSelect = {
  assetId: true,
  cancellationReason: true,
  checklist: true,
  completedAt: true,
  complianceDocuments: { orderBy: { createdAt: 'desc' }, select: complianceDocumentSelect },
  createdAt: true,
  definitionSnapshot: true,
  dueAt: true,
  id: true,
  inspectionType: { select: inspectionTypeSelect },
  inspectionTypeId: true,
  inspectionTypeVersion: true,
  inspectorMembershipId: true,
  observations: true,
  organizationId: true,
  result: true,
  scheduledAt: true,
  status: true,
  siteId: true,
  updatedAt: true,
  version: true,
} as const

type InspectionRow = Prisma.InspectionGetPayload<{ select: typeof inspectionSelect }>
type InspectionTypeRow = Prisma.InspectionTypeGetPayload<{ select: typeof inspectionTypeSelect }>

function parseChecklist(value: Prisma.JsonValue): InspectionChecklistItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (
      item === null ||
      Array.isArray(item) ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.required !== 'boolean' ||
      typeof item.completed !== 'boolean'
    ) {
      return []
    }
    return [
      {
        completed: item.completed,
        id: item.id,
        label: item.label,
        note: typeof item.note === 'string' ? item.note : null,
        required: item.required,
      },
    ]
  })
}

function checklistJson(items: readonly InspectionChecklistItem[]): Prisma.InputJsonArray {
  return items.map((item) => ({
    completed: item.completed,
    id: item.id,
    label: item.label,
    note: item.note,
    required: item.required,
  }))
}

function toInspection(row: InspectionRow) {
  return { ...row, checklist: parseChecklist(row.checklist) }
}

type InspectionRecord = ReturnType<typeof toInspection>

function toInspectionType(row: InspectionTypeRow) {
  const { checklistTemplate, ...inspectionType } = row
  return { ...inspectionType, checklist: parseChecklist(checklistTemplate) }
}

@Injectable()
export class InspectionsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listTypes(organizationId: string, query: InspectionTypeListQuery) {
    const scope = `organizations/${organizationId}/inspection-types/${query.category ?? 'all'}/${query.search ?? ''}`
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.inspectionType.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: inspectionTypeSelect,
      take: query.limit + 1,
      where: {
        AND: [
          ...(query.search
            ? [
                {
                  OR: [
                    { code: { contains: query.search, mode: Prisma.QueryMode.insensitive } },
                    { name: { contains: query.search, mode: Prisma.QueryMode.insensitive } },
                  ],
                },
              ]
            : []),
          ...(after
            ? [
                {
                  OR: [
                    { createdAt: { lt: after.createdAt } },
                    { createdAt: after.createdAt, id: { lt: after.id } },
                  ],
                },
              ]
            : []),
        ],
        organizationId,
        status: 'ACTIVE',
        ...(query.category ? { category: query.category } : {}),
      },
    })
    const page = toCursorPage(rows, query.limit, scope)
    return { ...page, data: page.data.map(toInspectionType) }
  }

  async findType(organizationId: string, inspectionTypeId: string) {
    const row = await this.prisma.inspectionType.findFirst({
      select: inspectionTypeSelect,
      where: { id: inspectionTypeId, organizationId },
    })
    return row === null ? null : toInspectionType(row)
  }

  async createType(
    organizationId: string,
    input: CreateInspectionTypeInput,
    checklist: readonly InspectionChecklistItem[],
  ) {
    const row = await this.prisma.inspectionType.create({
      data: {
        category: input.category,
        checklistTemplate: checklistJson(checklist),
        code: input.code,
        description: input.description ?? null,
        dueSoonDays: input.dueSoonDays,
        evidenceRequired: input.evidenceRequired,
        frequencyUnit: input.frequencyUnit,
        frequencyValue: input.frequencyValue,
        name: input.name,
        organizationId,
        recurrenceBasis: input.recurrenceBasis,
        regulatoryBasis: input.regulatoryBasis ?? null,
        warningDays: input.warningDays,
      },
      select: inspectionTypeSelect,
    })
    return toInspectionType(row)
  }

  async listInspections(organizationId: string, siteId: string, query: InspectionListQuery) {
    const scope = [
      `organizations/${organizationId}/sites/${siteId}/inspections`,
      query.assetId ?? 'all-assets',
      query.category ?? 'all-categories',
      query.status ?? 'all-statuses',
      query.result ?? 'all-results',
      query.search ?? '',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.inspection.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: inspectionSelect,
      take: query.limit + 1,
      where: {
        AND: [
          ...(query.search
            ? [
                {
                  OR: [
                    {
                      inspectionType: {
                        name: { contains: query.search, mode: Prisma.QueryMode.insensitive },
                      },
                    },
                    {
                      inspectionType: {
                        code: { contains: query.search, mode: Prisma.QueryMode.insensitive },
                      },
                    },
                  ],
                },
              ]
            : []),
          ...(after
            ? [
                {
                  OR: [
                    { createdAt: { lt: after.createdAt } },
                    { createdAt: after.createdAt, id: { lt: after.id } },
                  ],
                },
              ]
            : []),
        ],
        organizationId,
        siteId,
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.result ? { result: query.result } : {}),
        ...(query.category ? { inspectionType: { category: query.category } } : {}),
      },
    })
    const page = toCursorPage(rows, query.limit, scope)
    return { ...page, data: page.data.map(toInspection) }
  }

  async listAllForSite(organizationId: string, siteId: string) {
    const rows = await this.prisma.inspection.findMany({
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      select: inspectionSelect,
      where: { organizationId, siteId },
    })
    return rows.map(toInspection)
  }

  async findInspection(organizationId: string, siteId: string, inspectionId: string) {
    const row = await this.prisma.inspection.findFirst({
      select: inspectionSelect,
      where: { id: inspectionId, organizationId, siteId },
    })
    return row === null ? null : toInspection(row)
  }

  async schedule(
    organizationId: string,
    siteId: string,
    input: ScheduleInspectionInput,
    options: {
      checklist: readonly InspectionChecklistItem[]
      createdByMembershipId: string
      definitionSnapshot: Prisma.InputJsonObject
      inspectionTypeVersion: number
    },
  ) {
    const row = await this.prisma.inspection.create({
      data: {
        assetId: input.assetId,
        checklist: checklistJson(options.checklist),
        createdByMembershipId: options.createdByMembershipId,
        definitionSnapshot: options.definitionSnapshot,
        dueAt: new Date(input.dueAt),
        inspectionTypeId: input.inspectionTypeId,
        inspectionTypeVersion: options.inspectionTypeVersion,
        organizationId,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        siteId,
      },
      select: inspectionSelect,
    })
    return toInspection(row)
  }

  async completeAndScheduleNext(input: {
    actorMembershipId: string
    checklist: readonly InspectionChecklistItem[]
    completedAt: Date
    expectedVersion: number
    inspection: InspectionRecord
    nextChecklist: readonly InspectionChecklistItem[]
    nextDefinitionSnapshot: Prisma.InputJsonObject
    nextDueAt: Date
    nextInspectionTypeVersion: number
    record: RecordInspectionInput
  }): Promise<boolean> {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.inspection.updateMany({
        data: {
          checklist: checklistJson(input.checklist),
          completedAt: input.completedAt,
          inspectorMembershipId: input.actorMembershipId,
          observations: input.record.observations ?? null,
          result: input.record.result,
          status: 'COMPLETED',
          version: { increment: 1 },
        },
        where: {
          id: input.inspection.id,
          organizationId: input.inspection.organizationId,
          siteId: input.inspection.siteId,
          status: 'SCHEDULED',
          version: input.expectedVersion,
        },
      })
      if (updated.count !== 1) return false
      await database.inspection.create({
        data: {
          assetId: input.inspection.assetId,
          checklist: checklistJson(input.nextChecklist),
          createdByMembershipId: input.actorMembershipId,
          definitionSnapshot: input.nextDefinitionSnapshot,
          dueAt: input.nextDueAt,
          inspectionTypeId: input.inspection.inspectionTypeId,
          inspectionTypeVersion: input.nextInspectionTypeVersion,
          organizationId: input.inspection.organizationId,
          siteId: input.inspection.siteId,
        },
      })
      return true
    })
  }

  async createExternalReference(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: CreateComplianceReferenceInput,
    membershipId: string,
  ) {
    return this.prisma.$transaction(async (database) => {
      const document = await database.document.create({
        data: { organizationId, title: input.title },
      })
      const version = await database.documentVersion.create({
        data: {
          availableAt: new Date(),
          documentId: document.id,
          externalUrl: input.externalUrl,
          organizationId,
          source: 'EXTERNAL_REFERENCE',
          status: 'AVAILABLE',
          uploadedByMembershipId: membershipId,
          versionNumber: 1,
        },
      })
      return database.complianceDocument.create({
        data: {
          assetId,
          documentType: input.documentType,
          documentVersionId: version.id,
          effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          inspectionId: input.inspectionId,
          issuedAt: input.issuedAt ? new Date(input.issuedAt) : null,
          issuer: input.issuer ?? null,
          organizationId,
          referenceNumber: input.referenceNumber ?? null,
          siteId,
          verificationStatus: 'PENDING',
        },
        include: { documentVersion: true },
      })
    })
  }

  async initiateUpload(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: InitiateComplianceUploadInput,
    membershipId: string,
    objectKey: string,
  ) {
    return this.prisma.$transaction(async (database) => {
      const document = await database.document.create({
        data: { organizationId, title: input.title },
      })
      const version = await database.documentVersion.create({
        data: {
          documentId: document.id,
          mediaType: input.mediaType,
          objectKey,
          organizationId,
          originalFilename: input.fileName,
          sha256: input.sha256.toLocaleLowerCase(),
          sizeBytes: input.sizeBytes,
          source: 'UPLOAD',
          status: 'PENDING',
          uploadedByMembershipId: membershipId,
          versionNumber: 1,
        },
      })
      const complianceDocument = await database.complianceDocument.create({
        data: {
          assetId,
          documentType: input.documentType,
          documentVersionId: version.id,
          effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          inspectionId: input.inspectionId,
          issuedAt: input.issuedAt ? new Date(input.issuedAt) : null,
          issuer: input.issuer ?? null,
          organizationId,
          referenceNumber: input.referenceNumber ?? null,
          siteId,
          verificationStatus: 'PENDING',
        },
        include: { documentVersion: true },
      })
      return complianceDocument
    })
  }

  findComplianceDocument(organizationId: string, siteId: string, documentId: string) {
    return this.prisma.complianceDocument.findFirst({
      include: { documentVersion: true },
      where: { id: documentId, organizationId, siteId },
    })
  }

  async finalizeUpload(
    organizationId: string,
    siteId: string,
    documentId: string,
    documentVersionId: string,
    version: number,
  ) {
    return this.prisma.$transaction(async (database) => {
      const document = await database.complianceDocument.updateMany({
        data: { updatedAt: new Date(), version: { increment: 1 } },
        where: { id: documentId, organizationId, siteId, version },
      })
      if (document.count !== 1) return false
      const object = await database.documentVersion.updateMany({
        data: { availableAt: new Date(), status: 'AVAILABLE' },
        where: { id: documentVersionId, organizationId, status: 'PENDING' },
      })
      if (object.count !== 1) throw new Error('Pending document version was not found.')
      return true
    })
  }

  verifyDocument(
    organizationId: string,
    siteId: string,
    documentId: string,
    input: VerifyComplianceDocumentInput,
  ) {
    return this.prisma.complianceDocument.updateMany({
      data: { verificationStatus: input.verificationStatus, version: { increment: 1 } },
      where: {
        id: documentId,
        organizationId,
        siteId,
        version: input.expectedVersion,
      },
    })
  }
}

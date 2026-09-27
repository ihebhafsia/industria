import { randomUUID } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'

import { AssetsService } from '../../assets/application/assets.service'
import { AuditOutcome, AuditService } from '../../audit/audit.service'
import { DocumentStorageService } from '../../documents/document-storage.service'
import { SitesService } from '../../sites/application/sites.service'
import {
  InspectionsRepository,
  type InspectionChecklistItem,
} from '../database/inspections.repository'
import {
  deriveComplianceProjection,
  type ComplianceProjection,
} from '../domain/compliance-projection'
import {
  calculateNextInspectionDue,
  deriveInspectionDeadline,
  type InspectionDeadlineCategory,
} from '../domain/inspection-schedule'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type {
  CreateComplianceReferenceInput,
  CreateInspectionTypeInput,
  FinalizeComplianceUploadInput,
  InitiateComplianceUploadInput,
  RecordInspectionInput,
  ScheduleInspectionInput,
  VerifyComplianceDocumentInput,
} from '../dto/inspection-input'
import type {
  InspectionHistoryQuery,
  InspectionListQuery,
  InspectionTypeListQuery,
} from '../dto/inspection-query'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

type InspectionRecord = NonNullable<Awaited<ReturnType<InspectionsRepository['findInspection']>>>
type InspectionTypeRecord = NonNullable<Awaited<ReturnType<InspectionsRepository['findType']>>>

const conditionPriority: Readonly<Record<ComplianceProjection['condition'], number>> = {
  NOT_APPLICABLE: 0,
  COMPLIANT: 1,
  COMPLIANT_WITH_OBSERVATION: 2,
  TO_SCHEDULE: 3,
  NON_COMPLIANT: 4,
  OUT_OF_SERVICE: 5,
}

const deadlinePriority: Readonly<Record<InspectionDeadlineCategory, number>> = {
  SAFE: 0,
  WARNING: 1,
  DUE_SOON: 2,
  OVERDUE: 3,
}

@Injectable()
export class InspectionsService {
  constructor(
    @Inject(InspectionsRepository) private readonly inspections: InspectionsRepository,
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(DocumentStorageService) private readonly storage: DocumentStorageService,
  ) {}

  async listTypes(organizationId: string, query: InspectionTypeListQuery, context: TenantContext) {
    this.assertOrganizationScope(organizationId, context)
    return this.inspections.listTypes(organizationId, query)
  }

  async createType(
    organizationId: string,
    input: CreateInspectionTypeInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    this.assertOrganizationScope(organizationId, context)
    try {
      const created = await this.inspections.createType(
        organizationId,
        input,
        this.createChecklist(input.checklist),
      )
      await this.recordMutation(
        'inspection.type.created',
        'InspectionType',
        created.id,
        organizationId,
        actor,
        {
          category: input.category,
          code: input.code,
        },
      )
      return created
    } catch (error: unknown) {
      this.mapWriteError(error, 'An Inspection Type with this code already exists.')
    }
  }

  async list(
    organizationId: string,
    siteId: string,
    query: InspectionListQuery,
    context: TenantContext,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    if (query.assetId) await this.assertAsset(organizationId, siteId, query.assetId, context)
    const [page, assetMap] = await Promise.all([
      this.inspections.listInspections(organizationId, siteId, query),
      this.assetMap(organizationId, siteId, context),
    ])
    return {
      ...page,
      data: page.data.map((inspection) =>
        this.enrichInspection(inspection, site.timezone, assetMap),
      ),
    }
  }

  async get(organizationId: string, siteId: string, inspectionId: string, context: TenantContext) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const inspection = await this.findInspection(organizationId, siteId, inspectionId)
    const asset = await this.assertAsset(organizationId, siteId, inspection.assetId, context)
    return this.enrichInspection(
      inspection,
      site.timezone,
      new Map([[asset.id, this.assetSummary(asset)]]),
    )
  }

  async schedule(
    organizationId: string,
    siteId: string,
    input: ScheduleInspectionInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const asset = await this.assertAsset(organizationId, siteId, input.assetId, context)
    const type = await this.findType(organizationId, input.inspectionTypeId)
    try {
      const created = await this.inspections.schedule(organizationId, siteId, input, {
        checklist: type.checklist,
        createdByMembershipId: context.membershipId,
        definitionSnapshot: this.typeSnapshot(type),
        inspectionTypeVersion: type.version,
      })
      await this.recordMutation(
        'inspection.scheduled',
        'Inspection',
        created.id,
        organizationId,
        actor,
        {
          assetId: asset.id,
          inspectionTypeId: type.id,
          siteId,
        },
      )
      return this.enrichInspection(
        created,
        site.timezone,
        new Map([[asset.id, this.assetSummary(asset)]]),
      )
    } catch (error: unknown) {
      this.mapWriteError(
        error,
        'This inspection requirement already has a scheduled occurrence for the Asset.',
      )
    }
  }

  async record(
    organizationId: string,
    siteId: string,
    inspectionId: string,
    input: RecordInspectionInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const inspection = await this.findInspection(organizationId, siteId, inspectionId)
    await this.assertAsset(organizationId, siteId, inspection.assetId, context)
    if (inspection.status !== 'SCHEDULED') {
      throw new BadRequestException({
        code: 'INSPECTION_NOT_SCHEDULED',
        message: 'Only a scheduled inspection can be recorded.',
      })
    }
    const checklist = this.mergeChecklist(inspection.checklist, input.checklist)
    if (
      ['COMPLIANT', 'COMPLIANT_WITH_OBSERVATION'].includes(input.result) &&
      checklist.some((item) => item.required && !item.completed)
    ) {
      throw new BadRequestException({
        code: 'REQUIRED_CHECKLIST_INCOMPLETE',
        message: 'Complete every required checklist item before recording a compliant result.',
      })
    }
    const completedAt = input.completedAt ? new Date(input.completedAt) : new Date()
    if (completedAt > new Date()) {
      throw new BadRequestException({
        code: 'INSPECTION_COMPLETION_IN_FUTURE',
        message: 'Inspection completion time cannot be in the future.',
      })
    }
    const currentType = await this.findType(organizationId, inspection.inspectionTypeId)
    const basis =
      currentType.recurrenceBasis === 'PREVIOUS_DUE_DATE' ? inspection.dueAt : completedAt
    const nextDueAt = calculateNextInspectionDue({
      basis,
      frequencyUnit: currentType.frequencyUnit,
      frequencyValue: currentType.frequencyValue,
      timeZone: site.timezone,
    })
    const updated = await this.inspections.completeAndScheduleNext({
      actorMembershipId: context.membershipId,
      checklist,
      completedAt,
      expectedVersion: input.expectedVersion,
      inspection,
      nextChecklist: currentType.checklist,
      nextDefinitionSnapshot: this.typeSnapshot(currentType),
      nextDueAt,
      nextInspectionTypeVersion: currentType.version,
      record: input,
    })
    if (!updated) this.throwVersionConflict('Inspection')
    await this.recordMutation(
      'inspection.completed',
      'Inspection',
      inspectionId,
      organizationId,
      actor,
      {
        nextDueAt: nextDueAt.toISOString(),
        result: input.result,
        siteId,
      },
    )
    return this.get(organizationId, siteId, inspectionId, context)
  }

  async assetHistory(
    organizationId: string,
    siteId: string,
    assetId: string,
    query: InspectionHistoryQuery,
    context: TenantContext,
  ) {
    await this.assertAsset(organizationId, siteId, assetId, context)
    return this.list(organizationId, siteId, { ...query, assetId }, context)
  }

  async dashboard(organizationId: string, siteId: string, context: TenantContext) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const [records, assetMap] = await Promise.all([
      this.inspections.listAllForSite(organizationId, siteId),
      this.assetMap(organizationId, siteId, context),
    ])
    const enriched = records.map((inspection) =>
      this.enrichInspection(inspection, site.timezone, assetMap),
    )
    const scheduled = enriched.filter((inspection) => inspection.status === 'SCHEDULED')
    const upcoming = scheduled
      .filter(
        ({ deadlineCategory }) => deadlineCategory === 'WARNING' || deadlineCategory === 'DUE_SOON',
      )
      .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime())
    const overdue = scheduled.filter(({ deadlineCategory }) => deadlineCategory === 'OVERDUE')
    const nonCompliant = enriched.filter(
      ({ status, result }) =>
        status === 'COMPLETED' && (result === 'NON_COMPLIANT' || result === 'OUT_OF_SERVICE'),
    )
    return {
      generatedAt: new Date().toISOString(),
      metrics: {
        dueSoon: scheduled.filter(({ deadlineCategory }) => deadlineCategory === 'DUE_SOON').length,
        nonCompliantResults: nonCompliant.length,
        overdue: overdue.length,
        scheduled: scheduled.length,
      },
      overdue: overdue.slice(0, 8),
      upcoming: upcoming.slice(0, 8),
    }
  }

  async calendar(organizationId: string, siteId: string, context: TenantContext) {
    const dashboard = await this.dashboard(organizationId, siteId, context)
    const site = await this.sites.getById(context, siteId)
    const records = await this.inspections.listAllForSite(organizationId, siteId)
    const assetMap = await this.assetMap(organizationId, siteId, context)
    return {
      data: records
        .filter(({ status }) => status === 'SCHEDULED')
        .map((inspection) => this.enrichInspection(inspection, site.timezone, assetMap))
        .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime()),
      generatedAt: dashboard.generatedAt,
      timezone: site.timezone,
    }
  }

  async twinSummary(organizationId: string, siteId: string, context: TenantContext) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const [records, assetMap] = await Promise.all([
      this.inspections.listAllForSite(organizationId, siteId),
      this.assetMap(organizationId, siteId, context),
    ])
    const now = new Date()
    return {
      data: [...assetMap.values()].map((asset) => {
        const assetRecords = records.filter((inspection) => inspection.assetId === asset.id)
        const requirements = new Map<string, typeof assetRecords>()
        for (const record of assetRecords) {
          const group = requirements.get(record.inspectionTypeId) ?? []
          group.push(record)
          requirements.set(record.inspectionTypeId, group)
        }
        const projections = [...requirements.values()].map((group) =>
          this.projectRequirement(group, site.timezone, now),
        )
        return { assetId: asset.id, ...this.aggregateProjections(projections) }
      }),
      generatedAt: now.toISOString(),
    }
  }

  async createExternalReference(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: CreateComplianceReferenceInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertDocumentTarget(organizationId, siteId, assetId, input.inspectionId, context)
    const created = await this.inspections.createExternalReference(
      organizationId,
      siteId,
      assetId,
      input,
      context.membershipId,
    )
    await this.recordMutation(
      'compliance.document.referenced',
      'ComplianceDocument',
      created.id,
      organizationId,
      actor,
      {
        assetId,
        siteId,
      },
    )
    return created
  }

  async initiateUpload(
    organizationId: string,
    siteId: string,
    assetId: string,
    input: InitiateComplianceUploadInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertDocumentTarget(organizationId, siteId, assetId, input.inspectionId, context)
    const objectKey = `${organizationId}/${siteId}/${assetId}/${randomUUID()}`
    const uploadUrl = await this.storage.createUploadUrl({
      mediaType: input.mediaType,
      objectKey,
      sha256: input.sha256,
      sizeBytes: input.sizeBytes,
    })
    const created = await this.inspections.initiateUpload(
      organizationId,
      siteId,
      assetId,
      input,
      context.membershipId,
      objectKey,
    )
    await this.recordMutation(
      'compliance.document.upload_initiated',
      'ComplianceDocument',
      created.id,
      organizationId,
      actor,
      {
        assetId,
        siteId,
      },
    )
    return {
      document: created,
      expiresInSeconds: 600,
      requiredHeaders: {
        'content-type': input.mediaType,
        'x-amz-meta-sha256': input.sha256.toLocaleLowerCase(),
      },
      uploadUrl,
    }
  }

  async finalizeUpload(
    organizationId: string,
    siteId: string,
    documentId: string,
    input: FinalizeComplianceUploadInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const document = await this.findDocument(organizationId, siteId, documentId)
    const version = document.documentVersion
    if (!version.objectKey || !version.sha256 || version.sizeBytes === null) {
      throw new BadRequestException({
        code: 'DOCUMENT_NOT_UPLOAD',
        message: 'Only an initiated upload can be finalized.',
      })
    }
    const valid = await this.storage.verifyUploadedObject({
      objectKey: version.objectKey,
      sha256: version.sha256,
      sizeBytes: version.sizeBytes,
    })
    if (!valid) {
      throw new BadRequestException({
        code: 'DOCUMENT_INTEGRITY_MISMATCH',
        message: 'Uploaded object metadata does not match the initiated document.',
      })
    }
    const updated = await this.inspections.finalizeUpload(
      organizationId,
      siteId,
      documentId,
      version.id,
      input.expectedVersion,
    )
    if (!updated) this.throwVersionConflict('Compliance document')
    await this.recordMutation(
      'compliance.document.upload_finalized',
      'ComplianceDocument',
      documentId,
      organizationId,
      actor,
      { siteId },
    )
    return this.findDocument(organizationId, siteId, documentId)
  }

  async verifyDocument(
    organizationId: string,
    siteId: string,
    documentId: string,
    input: VerifyComplianceDocumentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const document = await this.findDocument(organizationId, siteId, documentId)
    if (document.documentVersion.status !== 'AVAILABLE') {
      throw new BadRequestException({
        code: 'DOCUMENT_NOT_AVAILABLE',
        message: 'A document must be available before its evidence can be verified.',
      })
    }
    const updated = await this.inspections.verifyDocument(organizationId, siteId, documentId, input)
    if (updated.count !== 1) this.throwVersionConflict('Compliance document')
    await this.recordMutation(
      'compliance.document.verified',
      'ComplianceDocument',
      documentId,
      organizationId,
      actor,
      {
        siteId,
        verificationStatus: input.verificationStatus,
      },
    )
    return this.findDocument(organizationId, siteId, documentId)
  }

  async downloadDocument(
    organizationId: string,
    siteId: string,
    documentId: string,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const document = await this.findDocument(organizationId, siteId, documentId)
    const version = document.documentVersion
    if (version.source === 'EXTERNAL_REFERENCE') {
      return { external: true, url: version.externalUrl }
    }
    if (version.status !== 'AVAILABLE' || !version.objectKey) {
      throw new BadRequestException({
        code: 'DOCUMENT_NOT_AVAILABLE',
        message: 'The uploaded document is not available.',
      })
    }
    return {
      external: false,
      expiresInSeconds: 300,
      url: await this.storage.createDownloadUrl(version.objectKey),
    }
  }

  private projectRequirement(records: readonly InspectionRecord[], timeZone: string, now: Date) {
    const documents = records.flatMap((record) =>
      record.complianceDocuments.map((document) => ({
        expiresAt: document.expiresAt,
        status: document.documentVersion.status,
        verificationStatus: document.verificationStatus,
      })),
    )
    return deriveComplianceProjection({
      documents,
      inspections: records.map((record) => {
        const deadline = deriveInspectionDeadline({
          dueAt: record.dueAt,
          dueSoonDays: record.inspectionType.dueSoonDays,
          now,
          timeZone,
          warningDays: record.inspectionType.warningDays,
        })
        return {
          completedAt: record.completedAt,
          deadlineCategory: deadline.category,
          daysRemaining: deadline.daysRemaining,
          dueAt: record.dueAt,
          evidenceRequired: record.inspectionType.evidenceRequired,
          result: record.result,
          status: record.status,
        }
      }),
      now,
    })
  }

  private aggregateProjections(projections: readonly ComplianceProjection[]): ComplianceProjection {
    if (projections.length === 0) {
      return deriveComplianceProjection({ documents: [], inspections: [], now: new Date() })
    }
    const condition = projections.reduce((worst, candidate) =>
      conditionPriority[candidate.condition] > conditionPriority[worst.condition]
        ? candidate
        : worst,
    )
    const deadlines = projections.filter(
      (
        projection,
      ): projection is ComplianceProjection & { deadlineCategory: InspectionDeadlineCategory } =>
        projection.deadlineCategory !== null,
    )
    const deadline = deadlines.reduce<
      (ComplianceProjection & { deadlineCategory: InspectionDeadlineCategory }) | null
    >(
      (worst, candidate) =>
        worst === null ||
        deadlinePriority[candidate.deadlineCategory] > deadlinePriority[worst.deadlineCategory]
          ? candidate
          : worst,
      null,
    )
    return {
      ...condition,
      deadlineCategory: deadline?.deadlineCategory ?? null,
      daysRemaining: deadline?.daysRemaining ?? null,
      documentCount: projections.reduce((total, projection) => total + projection.documentCount, 0),
      expiredDocumentCount: projections.reduce(
        (total, projection) => total + projection.expiredDocumentCount,
        0,
      ),
      nextInspectionAt: deadline?.nextInspectionAt ?? null,
    }
  }

  private enrichInspection(
    inspection: InspectionRecord,
    timeZone: string,
    assetMap: Map<string, { code: string; id: string; name: string; zoneId: string }>,
  ) {
    const deadline = deriveInspectionDeadline({
      dueAt: inspection.dueAt,
      dueSoonDays: inspection.inspectionType.dueSoonDays,
      now: new Date(),
      timeZone,
      warningDays: inspection.inspectionType.warningDays,
    })
    return {
      ...inspection,
      asset: assetMap.get(inspection.assetId) ?? null,
      daysRemaining: inspection.status === 'SCHEDULED' ? deadline.daysRemaining : null,
      deadlineCategory: inspection.status === 'SCHEDULED' ? deadline.category : null,
    }
  }

  private createChecklist(
    definitions: readonly { label: string; required: boolean }[],
  ): InspectionChecklistItem[] {
    return definitions.map((item) => ({
      completed: false,
      id: randomUUID(),
      label: item.label,
      note: null,
      required: item.required,
    }))
  }

  private mergeChecklist(
    checklist: readonly InspectionChecklistItem[],
    updates: RecordInspectionInput['checklist'],
  ): InspectionChecklistItem[] {
    const changes = new Map(updates.map((item) => [item.id, item]))
    if (
      changes.size !== updates.length ||
      updates.some((item) => !checklist.some((existing) => existing.id === item.id))
    ) {
      throw new BadRequestException({
        code: 'INVALID_CHECKLIST_ITEM',
        message: 'One or more checklist items do not belong to this inspection.',
      })
    }
    return checklist.map((item) => {
      const update = changes.get(item.id)
      return update ? { ...item, completed: update.completed, note: update.note ?? null } : item
    })
  }

  private typeSnapshot(type: InspectionTypeRecord): Prisma.InputJsonObject {
    return {
      category: type.category,
      code: type.code,
      dueSoonDays: type.dueSoonDays,
      evidenceRequired: type.evidenceRequired,
      frequencyUnit: type.frequencyUnit,
      frequencyValue: type.frequencyValue,
      name: type.name,
      recurrenceBasis: type.recurrenceBasis,
      regulatoryBasis: type.regulatoryBasis,
      version: type.version,
      warningDays: type.warningDays,
    }
  }

  private async assetMap(organizationId: string, siteId: string, context: TenantContext) {
    const page = await this.assets.list(
      organizationId,
      siteId,
      { archived: 'exclude', limit: 100 },
      context,
    )
    return new Map(page.data.map((asset) => [asset.id, this.assetSummary(asset)]))
  }

  private assetSummary(asset: { code: string; id: string; name: string; zoneId: string }) {
    return { code: asset.code, id: asset.id, name: asset.name, zoneId: asset.zoneId }
  }

  private async assertDocumentTarget(
    organizationId: string,
    siteId: string,
    assetId: string,
    inspectionId: string,
    context: TenantContext,
  ) {
    await this.assertAsset(organizationId, siteId, assetId, context)
    const inspection = await this.findInspection(organizationId, siteId, inspectionId)
    if (inspection.assetId !== assetId) {
      throw new NotFoundException({
        code: 'INSPECTION_NOT_FOUND',
        message: 'Inspection was not found.',
      })
    }
  }

  private async assertAsset(
    organizationId: string,
    siteId: string,
    assetId: string,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const asset = await this.assets.getById(organizationId, assetId, context)
    if (asset.siteId !== siteId || asset.archivedAt !== null) {
      throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
    }
    return asset
  }

  private async assertSiteScope(organizationId: string, siteId: string, context: TenantContext) {
    this.assertOrganizationScope(organizationId, context)
    return this.sites.getById(context, siteId)
  }

  private assertOrganizationScope(organizationId: string, context: TenantContext) {
    if (organizationId !== context.organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
  }

  private async findType(organizationId: string, typeId: string) {
    const type = await this.inspections.findType(organizationId, typeId)
    if (!type || type.status !== 'ACTIVE') {
      throw new NotFoundException({
        code: 'INSPECTION_TYPE_NOT_FOUND',
        message: 'Inspection Type was not found.',
      })
    }
    return type
  }

  private async findInspection(organizationId: string, siteId: string, inspectionId: string) {
    const inspection = await this.inspections.findInspection(organizationId, siteId, inspectionId)
    if (!inspection) {
      throw new NotFoundException({
        code: 'INSPECTION_NOT_FOUND',
        message: 'Inspection was not found.',
      })
    }
    return inspection
  }

  private async findDocument(organizationId: string, siteId: string, documentId: string) {
    const document = await this.inspections.findComplianceDocument(
      organizationId,
      siteId,
      documentId,
    )
    if (!document) {
      throw new NotFoundException({
        code: 'COMPLIANCE_DOCUMENT_NOT_FOUND',
        message: 'Compliance document was not found.',
      })
    }
    return document
  }

  private async recordMutation(
    action: string,
    targetType: string,
    targetId: string,
    organizationId: string,
    actor: MutationActor,
    metadata: Prisma.InputJsonObject,
  ) {
    await this.audit.recordSafely({
      action,
      actorUserId: actor.principal.userId,
      authSessionId: actor.principal.sessionId,
      organizationId,
      outcome: AuditOutcome.SUCCESS,
      targetId,
      targetType,
      ...actor.metadata,
      metadata,
    })
  }

  private mapWriteError(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({ code: 'INSPECTION_UNIQUE_CONFLICT', message })
    }
    throw error
  }

  private throwVersionConflict(entity: string): never {
    throw new ConflictException({
      code: 'INSPECTION_VERSION_CONFLICT',
      message: `${entity} changed after it was loaded. Reload it before saving again.`,
    })
  }
}

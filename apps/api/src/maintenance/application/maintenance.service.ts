import { randomUUID } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { MaintenanceScheduleType, Prisma, WorkOrderSource, WorkOrderStatus } from '@prisma/client'

import { AssetsService } from '../../assets/application/assets.service'
import { AuditOutcome, AuditService } from '../../audit/audit.service'
import { Permission } from '../../authorization/permission'
import { permissionsForRoles } from '../../authorization/role-permissions'
import { AuthorizationService } from '../../organizations/application/authorization.service'
import { SitesService } from '../../sites/application/sites.service'
import { MaintenanceRepository } from '../database/maintenance.repository'
import {
  calculateNextCalendarDue,
  calculateNextRuntimeDue,
  calendarMonthRange,
  calendarYearInTimeZone,
  classifyCalendarTiming,
  classifyRuntimeTiming,
  type MaintenanceTiming,
} from '../domain/maintenance-schedule'
import { deriveMaintenanceProjection } from '../domain/maintenance-visual-state'
import {
  canTransitionWorkOrder,
  incompleteRequiredChecklistItems,
  isActiveWorkOrderStatus,
} from '../domain/work-order-lifecycle'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type {
  ChecklistItem,
  CompletePlanUpdate,
  CreatePlanRecord,
  CreateWorkOrderRecord,
} from '../database/maintenance.repository'
import type {
  AddMaintenanceNoteInput,
  AssignWorkOrderInput,
  CreateMaintenancePlanInput,
  CreateManualWorkOrderInput,
  TransitionWorkOrderInput,
  UpdateChecklistInput,
  UpdateRuntimeInput,
} from '../dto/maintenance-input'
import type {
  MaintenanceHistoryQuery,
  MaintenancePlanListQuery,
  WorkOrderListQuery,
} from '../dto/maintenance-query'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

type PlanRecord = NonNullable<Awaited<ReturnType<MaintenanceRepository['findPlan']>>>
type WorkOrderRecord = NonNullable<Awaited<ReturnType<MaintenanceRepository['findWorkOrder']>>>

@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(MaintenanceRepository) private readonly maintenance: MaintenanceRepository,
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async listPlans(
    organizationId: string,
    siteId: string,
    query: MaintenancePlanListQuery,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    if (query.assetId) await this.assertAsset(organizationId, siteId, query.assetId, context)

    const page = await this.maintenance.listPlans(organizationId, siteId, query)
    const assetMap = await this.assetMap(organizationId, siteId, context)
    const enriched = page.data.map((plan) => ({
      ...plan,
      asset: assetMap.get(plan.assetId) ?? null,
      timing: this.planTiming(plan),
    }))
    return {
      ...page,
      data: query.timing ? enriched.filter(({ timing }) => timing === query.timing) : enriched,
    }
  }

  async getPlan(organizationId: string, siteId: string, planId: string, context: TenantContext) {
    await this.assertSiteScope(organizationId, siteId, context)
    const plan = await this.findPlan(organizationId, siteId, planId)
    const asset = await this.assertAsset(organizationId, siteId, plan.assetId, context)
    return { ...plan, asset: this.assetSummary(asset), timing: this.planTiming(plan) }
  }

  async createPlan(
    organizationId: string,
    siteId: string,
    input: CreateMaintenancePlanInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    await this.assertAsset(organizationId, siteId, input.assetId, context)
    if (input.defaultAssigneeMembershipId) {
      await this.assertMaintenanceAssignee(
        organizationId,
        input.defaultAssigneeMembershipId,
        siteId,
      )
    }

    const now = new Date()
    const base: CreatePlanRecord = {
      assetId: input.assetId,
      checklist: this.createChecklist(input.checklist),
      defaultPriority: input.defaultPriority,
      leadTimeDays:
        input.scheduleType === MaintenanceScheduleType.CALENDAR ? input.leadTimeDays : 0,
      name: input.name,
      scheduleTimezone: site.timezone,
      scheduleType: input.scheduleType,
      ...(input.defaultAssigneeMembershipId !== undefined
        ? { defaultAssigneeMembershipId: input.defaultAssigneeMembershipId }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    }
    const record: CreatePlanRecord =
      input.scheduleType === MaintenanceScheduleType.CALENDAR
        ? {
            ...base,
            calendarIntervalUnit: input.calendarIntervalUnit,
            calendarIntervalValue: input.calendarIntervalValue,
            nextDueAt: calculateNextCalendarDue({
              basis: input.startsAt ? new Date(input.startsAt) : now,
              intervalUnit: input.calendarIntervalUnit,
              intervalValue: input.calendarIntervalValue,
              timeZone: site.timezone,
            }),
          }
        : input.scheduleType === MaintenanceScheduleType.RUNTIME
          ? {
              ...base,
              currentRuntimeHours: input.currentRuntimeHours,
              nextDueRuntimeHours: calculateNextRuntimeDue(
                input.currentRuntimeHours,
                input.runtimeIntervalHours,
              ),
              runtimeIntervalHours: input.runtimeIntervalHours,
              runtimeLeadHours: input.runtimeLeadHours,
            }
          : base

    const created = await this.maintenance.createPlan(organizationId, siteId, record)
    await this.recordMutation(
      'maintenance.plan.created',
      'MaintenancePlan',
      created.id,
      organizationId,
      actor,
      {
        assetId: input.assetId,
        scheduleType: input.scheduleType,
        siteId,
      },
    )
    return {
      ...created,
      asset: this.assetSummary(
        await this.assertAsset(organizationId, siteId, input.assetId, context),
      ),
      timing: this.planTiming(created),
    }
  }

  async updateRuntime(
    organizationId: string,
    siteId: string,
    planId: string,
    input: UpdateRuntimeInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const plan = await this.findPlan(organizationId, siteId, planId)
    if (
      plan.scheduleType !== MaintenanceScheduleType.RUNTIME ||
      plan.currentRuntimeHours === null
    ) {
      throw new BadRequestException({
        code: 'PLAN_NOT_RUNTIME_BASED',
        message: 'Runtime can only be updated for an active runtime-based plan.',
      })
    }
    if (input.currentRuntimeHours < plan.currentRuntimeHours) {
      throw new BadRequestException({
        code: 'RUNTIME_CANNOT_DECREASE',
        message: 'Runtime hours cannot be lower than the last accepted value.',
      })
    }
    const updated = await this.maintenance.updateRuntime(
      organizationId,
      siteId,
      planId,
      input.expectedVersion,
      input.currentRuntimeHours,
    )
    if (!updated) this.throwVersionConflict('Maintenance plan')
    const persisted = await this.findPlan(organizationId, siteId, planId)
    await this.recordMutation(
      'maintenance.plan.runtime_updated',
      'MaintenancePlan',
      planId,
      organizationId,
      actor,
      {
        currentRuntimeHours: input.currentRuntimeHours,
        siteId,
      },
    )

    let generatedWorkOrder: WorkOrderRecord | null = null
    if (this.planTiming(persisted) === 'DUE_SOON' || this.planTiming(persisted) === 'OVERDUE') {
      generatedWorkOrder = await this.generatePlanWorkOrder(
        organizationId,
        siteId,
        persisted,
        context,
        actor,
        site.timezone,
      )
    }
    const asset = await this.assertAsset(organizationId, siteId, persisted.assetId, context)
    return {
      generatedWorkOrder:
        generatedWorkOrder === null
          ? null
          : {
              ...generatedWorkOrder,
              asset: this.assetSummary(asset),
              timing: this.workOrderTiming(generatedWorkOrder),
            },
      plan: {
        ...persisted,
        asset: this.assetSummary(asset),
        timing: this.planTiming(persisted),
      },
    }
  }

  async generateDueWorkOrders(
    organizationId: string,
    siteId: string,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const plans = await this.maintenance.listAllActivePlans(organizationId, siteId)
    const generated = []
    for (const plan of plans) {
      const timing = this.planTiming(plan)
      if (
        plan.scheduleType !== MaintenanceScheduleType.MANUAL &&
        (timing === 'DUE_SOON' || timing === 'OVERDUE')
      ) {
        const workOrder = await this.generatePlanWorkOrder(
          organizationId,
          siteId,
          plan,
          context,
          actor,
          site.timezone,
        )
        if (workOrder) generated.push(workOrder)
      }
    }
    const assets = await this.assetMap(organizationId, siteId, context)
    return {
      data: generated.map((workOrder) => ({
        ...workOrder,
        asset: assets.get(workOrder.assetId) ?? null,
        timing: this.workOrderTiming(workOrder),
      })),
      generatedCount: generated.length,
    }
  }

  async triggerPlan(
    organizationId: string,
    siteId: string,
    planId: string,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const plan = await this.findPlan(organizationId, siteId, planId)
    const timing = this.planTiming(plan)
    if (
      plan.scheduleType !== MaintenanceScheduleType.MANUAL &&
      timing !== 'DUE_SOON' &&
      timing !== 'OVERDUE'
    ) {
      throw new BadRequestException({
        code: 'PLAN_NOT_DUE',
        message: 'This plan has not entered its maintenance lead window.',
      })
    }
    const workOrder = await this.generatePlanWorkOrder(
      organizationId,
      siteId,
      plan,
      context,
      actor,
      site.timezone,
    )
    if (workOrder === null) {
      throw new ConflictException({
        code: 'PLAN_HAS_ACTIVE_WORK_ORDER',
        message: 'This plan already has an active work order.',
      })
    }
    const asset = await this.assertAsset(organizationId, siteId, workOrder.assetId, context)
    return {
      ...workOrder,
      asset: this.assetSummary(asset),
      timing: this.workOrderTiming(workOrder),
    }
  }

  async listWorkOrders(
    organizationId: string,
    siteId: string,
    query: WorkOrderListQuery,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    if (query.assetId) await this.assertAsset(organizationId, siteId, query.assetId, context)
    if (query.assignedMembershipId) {
      await this.authorization.getActiveMembershipForSite(
        organizationId,
        query.assignedMembershipId,
        siteId,
      )
    }
    const page = await this.maintenance.listWorkOrders(organizationId, siteId, query)
    const assetMap = await this.assetMap(organizationId, siteId, context)
    const enriched = page.data.map((workOrder) => ({
      ...workOrder,
      asset: assetMap.get(workOrder.assetId) ?? null,
      timing: this.workOrderTiming(workOrder),
    }))
    return {
      ...page,
      data: query.timing ? enriched.filter(({ timing }) => timing === query.timing) : enriched,
    }
  }

  async getWorkOrder(
    organizationId: string,
    siteId: string,
    workOrderId: string,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const workOrder = await this.findWorkOrder(organizationId, siteId, workOrderId)
    const asset = await this.assertAsset(organizationId, siteId, workOrder.assetId, context)
    return {
      ...workOrder,
      asset: this.assetSummary(asset),
      timing: this.workOrderTiming(workOrder),
    }
  }

  async createManualWorkOrder(
    organizationId: string,
    siteId: string,
    input: CreateManualWorkOrderInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const asset = await this.assertAsset(organizationId, siteId, input.assetId, context)
    if (input.assignedMembershipId) {
      await this.assertMaintenanceAssignee(organizationId, input.assignedMembershipId, siteId)
    }
    const created = await this.maintenance.createWorkOrder(
      organizationId,
      siteId,
      calendarYearInTimeZone(new Date(), site.timezone),
      {
        assetId: input.assetId,
        checklist: this.createChecklist(input.checklist),
        createdByMembershipId: context.membershipId,
        priority: input.priority,
        source: WorkOrderSource.MANUAL,
        title: input.title,
        ...(input.assignedMembershipId !== undefined
          ? { assignedMembershipId: input.assignedMembershipId }
          : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.dueAt !== undefined
          ? { dueAt: input.dueAt === null ? null : new Date(input.dueAt) }
          : {}),
        ...(input.scheduledAt !== undefined
          ? { scheduledAt: input.scheduledAt === null ? null : new Date(input.scheduledAt) }
          : {}),
      },
      false,
    )
    await this.recordMutation(
      'maintenance.work_order.created',
      'WorkOrder',
      created.id,
      organizationId,
      actor,
      {
        assetId: input.assetId,
        siteId,
      },
    )
    return { ...created, asset: this.assetSummary(asset), timing: this.workOrderTiming(created) }
  }

  async assignWorkOrder(
    organizationId: string,
    siteId: string,
    workOrderId: string,
    input: AssignWorkOrderInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    await this.findWorkOrder(organizationId, siteId, workOrderId)
    if (input.assignedMembershipId) {
      await this.assertMaintenanceAssignee(organizationId, input.assignedMembershipId, siteId)
    }
    const updated = await this.maintenance.assignWorkOrder({
      actorMembershipId: context.membershipId,
      assignedMembershipId: input.assignedMembershipId,
      expectedVersion: input.expectedVersion,
      organizationId,
      siteId,
      workOrderId,
      ...(input.scheduledAt !== undefined
        ? { scheduledAt: input.scheduledAt === null ? null : new Date(input.scheduledAt) }
        : {}),
    })
    if (!updated) this.throwVersionConflict('Work order')
    await this.recordMutation(
      'maintenance.work_order.assigned',
      'WorkOrder',
      workOrderId,
      organizationId,
      actor,
      {
        assignedMembershipId: input.assignedMembershipId,
        siteId,
      },
    )
    return this.getWorkOrder(organizationId, siteId, workOrderId, context)
  }

  async updateChecklist(
    organizationId: string,
    siteId: string,
    workOrderId: string,
    input: UpdateChecklistInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const workOrder = await this.findWorkOrder(organizationId, siteId, workOrderId)
    this.assertExecutionAccess(context, workOrder)
    const updates = new Map(input.items.map((item) => [item.id, item.completed]))
    if (
      updates.size !== input.items.length ||
      input.items.some(({ id }) => !workOrder.checklist.some((item) => item.id === id))
    ) {
      throw new BadRequestException({
        code: 'INVALID_CHECKLIST_ITEM',
        message: 'One or more checklist items do not belong to this work order.',
      })
    }
    const now = new Date().toISOString()
    const checklist = workOrder.checklist.map((item) => {
      const completed = updates.get(item.id)
      return completed === undefined
        ? item
        : {
            ...item,
            completed,
            completedAt: completed ? (item.completedAt ?? now) : null,
          }
    })
    const updated = await this.maintenance.updateChecklist({
      actorMembershipId: context.membershipId,
      checklist,
      expectedVersion: input.expectedVersion,
      organizationId,
      siteId,
      workOrderId,
    })
    if (!updated) this.throwVersionConflict('Work order')
    await this.recordMutation(
      'maintenance.work_order.checklist_updated',
      'WorkOrder',
      workOrderId,
      organizationId,
      actor,
      { siteId },
    )
    return this.getWorkOrder(organizationId, siteId, workOrderId, context)
  }

  async transitionWorkOrder(
    organizationId: string,
    siteId: string,
    workOrderId: string,
    input: TransitionWorkOrderInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const workOrder = await this.findWorkOrder(organizationId, siteId, workOrderId)
    this.assertExecutionAccess(context, workOrder)
    if (!canTransitionWorkOrder(workOrder.status, input.status)) {
      throw new BadRequestException({
        code: 'INVALID_WORK_ORDER_TRANSITION',
        message: `A work order cannot transition from ${workOrder.status} to ${input.status}.`,
      })
    }
    const manager = context.permissions.includes(Permission.MAINTENANCE_MANAGE)
    if (!manager && !['IN_PROGRESS', 'BLOCKED', 'COMPLETED'].includes(input.status)) {
      throw new ForbiddenException({
        code: 'WORK_ORDER_TRANSITION_DENIED',
        message: 'The requested transition requires maintenance management permission.',
      })
    }
    if (input.status === WorkOrderStatus.COMPLETED) {
      if (incompleteRequiredChecklistItems(workOrder.checklist) > 0) {
        throw new BadRequestException({
          code: 'REQUIRED_CHECKLIST_INCOMPLETE',
          message: 'Complete every required checklist item before completing the work order.',
        })
      }
      if (!input.completionSummary) {
        throw new BadRequestException({
          code: 'COMPLETION_SUMMARY_REQUIRED',
          message: 'A completion summary is required.',
        })
      }
    }

    const planUpdate =
      input.status === WorkOrderStatus.COMPLETED && workOrder.maintenancePlanId
        ? await this.completedPlanUpdate(
            organizationId,
            siteId,
            workOrder.maintenancePlanId,
            site.timezone,
          )
        : undefined
    const updated = await this.maintenance.transitionWorkOrder({
      actorMembershipId: context.membershipId,
      expectedVersion: input.expectedVersion,
      fromStatus: workOrder.status,
      organizationId,
      siteId,
      toStatus: input.status,
      workOrderId,
      ...(input.completionSummary !== undefined
        ? { completionSummary: input.completionSummary }
        : {}),
      ...(planUpdate !== undefined ? { planUpdate } : {}),
    })
    if (!updated) this.throwVersionConflict('Work order')
    await this.recordMutation(
      'maintenance.work_order.transitioned',
      'WorkOrder',
      workOrderId,
      organizationId,
      actor,
      {
        fromStatus: workOrder.status,
        siteId,
        toStatus: input.status,
      },
    )
    return this.getWorkOrder(organizationId, siteId, workOrderId, context)
  }

  async addNote(
    organizationId: string,
    siteId: string,
    workOrderId: string,
    input: AddMaintenanceNoteInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    const workOrder = await this.findWorkOrder(organizationId, siteId, workOrderId)
    this.assertExecutionAccess(context, workOrder)
    const event = await this.maintenance.addNote({
      actorMembershipId: context.membershipId,
      assetId: workOrder.assetId,
      note: input.note,
      organizationId,
      siteId,
      workOrderId,
    })
    await this.recordMutation(
      'maintenance.work_order.note_added',
      'WorkOrder',
      workOrderId,
      organizationId,
      actor,
      { siteId },
    )
    return event
  }

  async getAssetHistory(
    organizationId: string,
    siteId: string,
    assetId: string,
    query: MaintenanceHistoryQuery,
    context: TenantContext,
  ) {
    await this.assertSiteScope(organizationId, siteId, context)
    await this.assertAsset(organizationId, siteId, assetId, context)
    return this.maintenance.listAssetHistory(organizationId, siteId, assetId, query)
  }

  async getDashboard(organizationId: string, siteId: string, context: TenantContext) {
    const site = await this.assertSiteScope(organizationId, siteId, context)
    const [plans, workOrders, assetMap] = await Promise.all([
      this.maintenance.listAllActivePlans(organizationId, siteId),
      this.maintenance.listAllWorkOrders(organizationId, siteId),
      this.assetMap(organizationId, siteId, context),
    ])
    const now = new Date()
    const { start, endExclusive } = calendarMonthRange(now, site.timezone)
    const active = workOrders.filter(({ status }) => isActiveWorkOrderStatus(status))
    const overdue = active.filter((workOrder) => this.workOrderTiming(workOrder) === 'OVERDUE')
    const dueSoon = active.filter((workOrder) => this.workOrderTiming(workOrder) === 'DUE_SOON')
    const completedThisMonth = workOrders.filter(
      ({ completedAt }) =>
        completedAt !== null && completedAt >= start && completedAt < endExclusive,
    )

    return {
      generatedAt: now.toISOString(),
      metrics: {
        completedThisMonth: completedThisMonth.length,
        dueSoon: dueSoon.length,
        openCriticalWorkOrders: active.filter(({ priority }) => priority === 'CRITICAL').length,
        overdueWorkOrders: overdue.length,
      },
      overdue: overdue.slice(0, 8).map((workOrder) => ({
        ...workOrder,
        asset: assetMap.get(workOrder.assetId) ?? null,
        timing: 'OVERDUE' as const,
      })),
      plansDueSoon: plans
        .filter((plan) => this.planTiming(plan) === 'DUE_SOON')
        .slice(0, 8)
        .map((plan) => ({
          ...plan,
          asset: assetMap.get(plan.assetId) ?? null,
          timing: 'DUE_SOON' as const,
        })),
      upcoming: dueSoon.slice(0, 8).map((workOrder) => ({
        ...workOrder,
        asset: assetMap.get(workOrder.assetId) ?? null,
        timing: 'DUE_SOON' as const,
      })),
    }
  }

  async getTwinSummary(organizationId: string, siteId: string, context: TenantContext) {
    await this.assertSiteScope(organizationId, siteId, context)
    const [plans, workOrders, assetMap] = await Promise.all([
      this.maintenance.listAllActivePlans(organizationId, siteId),
      this.maintenance.listAllWorkOrders(organizationId, siteId),
      this.assetMap(organizationId, siteId, context),
    ])

    return {
      data: [...assetMap.values()].map((asset) => {
        const assetPlans = plans
          .filter((plan) => plan.assetId === asset.id)
          .map((plan) => ({
            nextDueAt: plan.nextDueAt,
            nextDueRuntimeHours: plan.nextDueRuntimeHours,
            timing: this.planTiming(plan),
          }))
        const assetWorkOrders = workOrders
          .filter((workOrder) => workOrder.assetId === asset.id)
          .map((workOrder) => ({
            priority: workOrder.priority,
            status: workOrder.status,
            timing: this.workOrderTiming(workOrder),
          }))
        return {
          assetId: asset.id,
          ...deriveMaintenanceProjection({ plans: assetPlans, workOrders: assetWorkOrders }),
        }
      }),
      generatedAt: new Date().toISOString(),
    }
  }

  async listAssignees(organizationId: string, siteId: string, context: TenantContext) {
    await this.assertSiteScope(organizationId, siteId, context)
    const memberships = await this.authorization.listActiveMembershipsForSite(
      organizationId,
      siteId,
    )
    return {
      data: memberships.filter((membership) =>
        permissionsForRoles(membership.roles.map(({ role }) => role)).includes(
          Permission.MAINTENANCE_EXECUTE,
        ),
      ),
    }
  }

  private async assertMaintenanceAssignee(
    organizationId: string,
    membershipId: string,
    siteId: string,
  ) {
    const membership = await this.authorization.getActiveMembershipForSite(
      organizationId,
      membershipId,
      siteId,
    )
    if (
      !permissionsForRoles(membership.roles.map(({ role }) => role)).includes(
        Permission.MAINTENANCE_EXECUTE,
      )
    ) {
      throw new BadRequestException({
        code: 'ASSIGNEE_NOT_ELIGIBLE',
        message: 'The selected membership cannot execute maintenance work.',
      })
    }
    return membership
  }

  private async generatePlanWorkOrder(
    organizationId: string,
    siteId: string,
    plan: PlanRecord,
    context: TenantContext,
    actor: MutationActor,
    timeZone: string,
  ): Promise<WorkOrderRecord | null> {
    const existing = (await this.maintenance.listAllWorkOrders(organizationId, siteId)).find(
      (workOrder) =>
        workOrder.maintenancePlanId === plan.id && isActiveWorkOrderStatus(workOrder.status),
    )
    if (existing) return null

    const asset = await this.assertAsset(organizationId, siteId, plan.assetId, context)
    const snapshot: Prisma.InputJsonObject = {
      calendarIntervalUnit: plan.calendarIntervalUnit,
      calendarIntervalValue: plan.calendarIntervalValue,
      name: plan.name,
      nextDueAt: plan.nextDueAt?.toISOString() ?? null,
      nextDueRuntimeHours: plan.nextDueRuntimeHours,
      runtimeIntervalHours: plan.runtimeIntervalHours,
      scheduleTimezone: plan.scheduleTimezone,
      scheduleType: plan.scheduleType,
    }
    const input: CreateWorkOrderRecord = {
      assetId: plan.assetId,
      assignedMembershipId: plan.defaultAssigneeMembershipId,
      checklist: plan.checklist,
      createdByMembershipId: context.membershipId,
      description: plan.description,
      dueAt: plan.nextDueAt,
      dueRuntimeHours: plan.nextDueRuntimeHours,
      maintenancePlanId: plan.id,
      planSnapshot: snapshot,
      planVersion: plan.version,
      priority: plan.defaultPriority,
      source: WorkOrderSource.PLAN,
      title: `${plan.name} — ${asset.code}`,
    }

    try {
      const created = await this.maintenance.createWorkOrder(
        organizationId,
        siteId,
        calendarYearInTimeZone(new Date(), timeZone),
        input,
        true,
      )
      await this.recordMutation(
        'maintenance.work_order.generated',
        'WorkOrder',
        created.id,
        organizationId,
        actor,
        {
          assetId: plan.assetId,
          planId: plan.id,
          siteId,
        },
      )
      return created
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        return null
      throw error
    }
  }

  private async completedPlanUpdate(
    organizationId: string,
    siteId: string,
    planId: string,
    timeZone: string,
  ): Promise<CompletePlanUpdate> {
    const plan = await this.findPlan(organizationId, siteId, planId)
    const completedAt = new Date()
    if (
      plan.scheduleType === MaintenanceScheduleType.CALENDAR &&
      plan.calendarIntervalUnit &&
      plan.calendarIntervalValue
    ) {
      return {
        id: plan.id,
        nextDueAt: calculateNextCalendarDue({
          basis: completedAt,
          intervalUnit: plan.calendarIntervalUnit,
          intervalValue: plan.calendarIntervalValue,
          timeZone,
        }),
      }
    }
    if (
      plan.scheduleType === MaintenanceScheduleType.RUNTIME &&
      plan.currentRuntimeHours !== null &&
      plan.runtimeIntervalHours !== null
    ) {
      return {
        id: plan.id,
        nextDueRuntimeHours: calculateNextRuntimeDue(
          plan.currentRuntimeHours,
          plan.runtimeIntervalHours,
        ),
        runtimeAtLastCompletion: plan.currentRuntimeHours,
      }
    }
    return { id: plan.id }
  }

  private planTiming(plan: PlanRecord): MaintenanceTiming {
    if (plan.status !== 'ACTIVE') return 'NOT_DUE'
    if (plan.scheduleType === MaintenanceScheduleType.MANUAL) return 'MANUAL'
    if (plan.scheduleType === MaintenanceScheduleType.CALENDAR && plan.nextDueAt) {
      return classifyCalendarTiming(plan.nextDueAt, plan.leadTimeDays, new Date())
    }
    if (
      plan.scheduleType === MaintenanceScheduleType.RUNTIME &&
      plan.currentRuntimeHours !== null &&
      plan.nextDueRuntimeHours !== null &&
      plan.runtimeLeadHours !== null
    ) {
      return classifyRuntimeTiming(
        plan.currentRuntimeHours,
        plan.nextDueRuntimeHours,
        plan.runtimeLeadHours,
      )
    }
    return 'NOT_DUE'
  }

  private workOrderTiming(workOrder: WorkOrderRecord): MaintenanceTiming {
    if (!isActiveWorkOrderStatus(workOrder.status)) return 'NOT_DUE'
    if (workOrder.dueAt) {
      return workOrder.dueAt.getTime() <= Date.now() ? 'OVERDUE' : 'DUE_SOON'
    }
    if (
      workOrder.dueRuntimeHours !== null &&
      workOrder.maintenancePlan?.currentRuntimeHours !== null &&
      workOrder.maintenancePlan?.currentRuntimeHours !== undefined
    ) {
      return workOrder.maintenancePlan.currentRuntimeHours >= workOrder.dueRuntimeHours
        ? 'OVERDUE'
        : 'DUE_SOON'
    }
    return 'MANUAL'
  }

  private createChecklist(
    definitions: readonly { label: string; required: boolean }[],
  ): ChecklistItem[] {
    return definitions.map((item) => ({
      completed: false,
      completedAt: null,
      id: randomUUID(),
      label: item.label,
      required: item.required,
    }))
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

  private async assertAsset(
    organizationId: string,
    siteId: string,
    assetId: string,
    context: TenantContext,
  ) {
    const asset = await this.assets.getById(organizationId, assetId, context)
    if (asset.siteId !== siteId || asset.archivedAt !== null) {
      throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
    }
    return asset
  }

  private async assertSiteScope(organizationId: string, siteId: string, context: TenantContext) {
    if (organizationId !== context.organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
    return this.sites.getById(context, siteId)
  }

  private async findPlan(organizationId: string, siteId: string, planId: string) {
    const plan = await this.maintenance.findPlan(organizationId, siteId, planId)
    if (plan === null) {
      throw new NotFoundException({
        code: 'MAINTENANCE_PLAN_NOT_FOUND',
        message: 'Maintenance plan was not found.',
      })
    }
    return plan
  }

  private async findWorkOrder(organizationId: string, siteId: string, workOrderId: string) {
    const workOrder = await this.maintenance.findWorkOrder(organizationId, siteId, workOrderId)
    if (workOrder === null) {
      throw new NotFoundException({
        code: 'WORK_ORDER_NOT_FOUND',
        message: 'Work order was not found.',
      })
    }
    return workOrder
  }

  private assertExecutionAccess(context: TenantContext, workOrder: WorkOrderRecord): void {
    if (
      !context.permissions.includes(Permission.MAINTENANCE_MANAGE) &&
      workOrder.assignedMembershipId !== context.membershipId
    ) {
      throw new ForbiddenException({
        code: 'WORK_ORDER_EXECUTION_DENIED',
        message: 'Technicians may execute only work orders assigned to their membership.',
      })
    }
  }

  private async recordMutation(
    action: string,
    targetType: string,
    targetId: string,
    organizationId: string,
    actor: MutationActor,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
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

  private throwVersionConflict(entity: string): never {
    throw new ConflictException({
      code: 'MAINTENANCE_VERSION_CONFLICT',
      message: `${entity} changed after it was loaded. Reload it before saving again.`,
    })
  }
}

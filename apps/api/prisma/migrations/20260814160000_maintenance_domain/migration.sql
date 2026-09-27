-- Phase 8: preventive maintenance plans, work orders, and immutable domain history.

CREATE TYPE "maintenance_schedule_type" AS ENUM ('CALENDAR', 'RUNTIME', 'MANUAL');
CREATE TYPE "calendar_interval_unit" AS ENUM ('DAY', 'WEEK', 'MONTH', 'YEAR');
CREATE TYPE "maintenance_plan_status" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TYPE "work_order_status" AS ENUM ('OPEN', 'PLANNED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "work_order_priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "work_order_source" AS ENUM ('PLAN', 'MANUAL');
CREATE TYPE "maintenance_event_type" AS ENUM ('CREATED', 'GENERATED', 'ASSIGNED', 'STATUS_CHANGED', 'CHECKLIST_UPDATED', 'NOTE_ADDED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "maintenance_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "schedule_type" "maintenance_schedule_type" NOT NULL,
    "status" "maintenance_plan_status" NOT NULL DEFAULT 'ACTIVE',
    "default_priority" "work_order_priority" NOT NULL DEFAULT 'MEDIUM',
    "calendar_interval_value" INTEGER,
    "calendar_interval_unit" "calendar_interval_unit",
    "schedule_timezone" VARCHAR(100) NOT NULL,
    "next_due_at" TIMESTAMPTZ(3),
    "lead_time_days" INTEGER NOT NULL DEFAULT 14,
    "runtime_interval_hours" DECIMAL(12,2),
    "runtime_lead_hours" DECIMAL(12,2),
    "current_runtime_hours" DECIMAL(12,2),
    "runtime_at_last_completion" DECIMAL(12,2),
    "next_due_runtime_hours" DECIMAL(12,2),
    "default_assignee_membership_id" UUID,
    "checklist_template" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "maintenance_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "maintenance_plans_version_check" CHECK ("version" > 0),
    CONSTRAINT "maintenance_plans_lead_time_check" CHECK ("lead_time_days" >= 0 AND "lead_time_days" <= 3650),
    CONSTRAINT "maintenance_plans_checklist_array_check" CHECK (jsonb_typeof("checklist_template") = 'array'),
    CONSTRAINT "maintenance_plans_schedule_config_check" CHECK (
      (
        "schedule_type" = 'CALENDAR'
        AND "calendar_interval_value" IS NOT NULL AND "calendar_interval_value" > 0
        AND "calendar_interval_unit" IS NOT NULL
        AND "next_due_at" IS NOT NULL
        AND "runtime_interval_hours" IS NULL
        AND "runtime_lead_hours" IS NULL
        AND "current_runtime_hours" IS NULL
        AND "runtime_at_last_completion" IS NULL
        AND "next_due_runtime_hours" IS NULL
      ) OR (
        "schedule_type" = 'RUNTIME'
        AND "calendar_interval_value" IS NULL
        AND "calendar_interval_unit" IS NULL
        AND "next_due_at" IS NULL
        AND "runtime_interval_hours" IS NOT NULL AND "runtime_interval_hours" > 0
        AND "runtime_lead_hours" IS NOT NULL AND "runtime_lead_hours" >= 0
        AND "current_runtime_hours" IS NOT NULL AND "current_runtime_hours" >= 0
        AND "next_due_runtime_hours" IS NOT NULL AND "next_due_runtime_hours" > 0
      ) OR (
        "schedule_type" = 'MANUAL'
        AND "calendar_interval_value" IS NULL
        AND "calendar_interval_unit" IS NULL
        AND "next_due_at" IS NULL
        AND "runtime_interval_hours" IS NULL
        AND "runtime_lead_hours" IS NULL
        AND "current_runtime_hours" IS NULL
        AND "runtime_at_last_completion" IS NULL
        AND "next_due_runtime_hours" IS NULL
      )
    )
);

CREATE TABLE "work_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "maintenance_plan_id" UUID,
    "number" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "source" "work_order_source" NOT NULL,
    "status" "work_order_status" NOT NULL DEFAULT 'OPEN',
    "priority" "work_order_priority" NOT NULL DEFAULT 'MEDIUM',
    "due_at" TIMESTAMPTZ(3),
    "due_runtime_hours" DECIMAL(12,2),
    "scheduled_at" TIMESTAMPTZ(3),
    "assigned_membership_id" UUID,
    "checklist" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "plan_version" INTEGER,
    "plan_snapshot" JSONB,
    "completion_summary" TEXT,
    "completed_at" TIMESTAMPTZ(3),
    "completed_by_membership_id" UUID,
    "created_by_membership_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "work_orders_version_check" CHECK ("version" > 0),
    CONSTRAINT "work_orders_checklist_array_check" CHECK (jsonb_typeof("checklist") = 'array'),
    CONSTRAINT "work_orders_source_plan_check" CHECK (
      ("source" = 'PLAN' AND "maintenance_plan_id" IS NOT NULL AND "plan_version" IS NOT NULL AND "plan_snapshot" IS NOT NULL)
      OR ("source" = 'MANUAL' AND "maintenance_plan_id" IS NULL AND "plan_version" IS NULL AND "plan_snapshot" IS NULL)
    ),
    CONSTRAINT "work_orders_completion_check" CHECK (
      ("status" = 'COMPLETED' AND "completed_at" IS NOT NULL AND "completed_by_membership_id" IS NOT NULL AND length(btrim("completion_summary")) > 0)
      OR ("status" <> 'COMPLETED' AND "completed_at" IS NULL AND "completed_by_membership_id" IS NULL AND "completion_summary" IS NULL)
    ),
    CONSTRAINT "work_orders_due_runtime_check" CHECK ("due_runtime_hours" IS NULL OR "due_runtime_hours" >= 0)
);

CREATE TABLE "maintenance_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "type" "maintenance_event_type" NOT NULL,
    "actor_membership_id" UUID,
    "note" TEXT,
    "from_status" "work_order_status",
    "to_status" "work_order_status",
    "metadata" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_order_counters" (
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "next_number" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "work_order_counters_pkey" PRIMARY KEY ("organization_id", "site_id", "year"),
    CONSTRAINT "work_order_counters_year_check" CHECK ("year" BETWEEN 2000 AND 9999),
    CONSTRAINT "work_order_counters_next_number_check" CHECK ("next_number" > 0)
);

CREATE UNIQUE INDEX "maintenance_plans_scope_id_key" ON "maintenance_plans"("organization_id", "site_id", "asset_id", "id");
CREATE INDEX "maintenance_plans_calendar_due_idx" ON "maintenance_plans"("organization_id", "site_id", "status", "next_due_at");
CREATE INDEX "maintenance_plans_asset_status_idx" ON "maintenance_plans"("organization_id", "site_id", "asset_id", "status");

CREATE UNIQUE INDEX "work_orders_organization_id_site_id_number_key" ON "work_orders"("organization_id", "site_id", "number");
CREATE UNIQUE INDEX "work_orders_scope_id_key" ON "work_orders"("organization_id", "site_id", "asset_id", "id");
CREATE INDEX "work_orders_status_due_idx" ON "work_orders"("organization_id", "site_id", "status", "due_at");
CREATE INDEX "work_orders_priority_status_idx" ON "work_orders"("organization_id", "site_id", "priority", "status");
CREATE INDEX "work_orders_asset_created_idx" ON "work_orders"("organization_id", "site_id", "asset_id", "created_at");
CREATE INDEX "work_orders_assignee_status_idx" ON "work_orders"("organization_id", "assigned_membership_id", "status");
CREATE UNIQUE INDEX "work_orders_one_active_plan_order_key"
  ON "work_orders"("organization_id", "site_id", "maintenance_plan_id")
  WHERE "maintenance_plan_id" IS NOT NULL AND "status" IN ('OPEN', 'PLANNED', 'IN_PROGRESS', 'BLOCKED');

CREATE INDEX "maintenance_events_asset_time_idx" ON "maintenance_events"("organization_id", "site_id", "asset_id", "occurred_at", "id");
CREATE INDEX "maintenance_events_work_order_time_idx" ON "maintenance_events"("organization_id", "site_id", "work_order_id", "occurred_at", "id");

ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_default_assignee_fkey" FOREIGN KEY ("organization_id", "default_assignee_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_plan_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "maintenance_plan_id") REFERENCES "maintenance_plans"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_assignee_fkey" FOREIGN KEY ("organization_id", "assigned_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_creator_fkey" FOREIGN KEY ("organization_id", "created_by_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_completer_fkey" FOREIGN KEY ("organization_id", "completed_by_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_work_order_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "work_order_id") REFERENCES "work_orders"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_actor_fkey" FOREIGN KEY ("organization_id", "actor_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "work_order_counters" ADD CONSTRAINT "work_order_counters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "work_order_counters" ADD CONSTRAINT "work_order_counters_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

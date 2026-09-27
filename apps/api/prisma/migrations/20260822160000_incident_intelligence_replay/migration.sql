CREATE TYPE "incident_severity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "incident_status" AS ENUM ('OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED');
CREATE TYPE "incident_root_cause_category" AS ENUM (
  'MECHANICAL', 'ELECTRICAL', 'PROCESS', 'SOFTWARE_CONTROL', 'SENSOR',
  'ENVIRONMENTAL', 'HUMAN', 'UNKNOWN', 'OTHER'
);
CREATE TYPE "incident_event_type" AS ENUM (
  'INCIDENT_CREATED', 'INCIDENT_ACKNOWLEDGED', 'STATUS_CHANGED', 'ASSET_ATTACHED',
  'ALERT_ATTACHED', 'ALERT_TRIGGERED', 'TECHNICIAN_ASSIGNED', 'COMMENT_ADDED',
  'WORK_ORDER_CREATED', 'MITIGATION_STARTED', 'MITIGATION_COMPLETED',
  'ROOT_CAUSE_IDENTIFIED', 'INCIDENT_RESOLVED', 'ASSET_STATUS_CHANGED',
  'TELEMETRY_ANOMALY'
);
CREATE TYPE "incident_event_source" AS ENUM ('USER', 'SYSTEM');

CREATE TABLE "incident_counters" (
  "organization_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "next_number" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "incident_counters_pkey" PRIMARY KEY ("organization_id", "year"),
  CONSTRAINT "incident_counters_positive_check" CHECK ("next_number" > 0),
  CONSTRAINT "incident_counters_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "incidents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "title" VARCHAR(240) NOT NULL,
  "description" TEXT,
  "severity" "incident_severity" NOT NULL,
  "status" "incident_status" NOT NULL DEFAULT 'OPEN',
  "primary_asset_id" UUID NOT NULL,
  "assigned_to_user_id" UUID,
  "detected_at" TIMESTAMPTZ(3) NOT NULL,
  "started_at" TIMESTAMPTZ(3) NOT NULL,
  "acknowledged_at" TIMESTAMPTZ(3),
  "mitigation_started_at" TIMESTAMPTZ(3),
  "mitigated_at" TIMESTAMPTZ(3),
  "resolved_at" TIMESTAMPTZ(3),
  "root_cause_category" "incident_root_cause_category",
  "root_cause_summary" TEXT,
  "resolution_summary" TEXT,
  "created_by_user_id" UUID NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "incidents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "incidents_reference_format_check" CHECK ("reference" ~ '^INC-[0-9]{4}-[0-9]{5}$'),
  CONSTRAINT "incidents_version_check" CHECK ("version" > 0),
  CONSTRAINT "incidents_time_order_check" CHECK (
    "started_at" <= "detected_at"
    AND ("acknowledged_at" IS NULL OR "acknowledged_at" >= "started_at")
    AND ("mitigation_started_at" IS NULL OR "mitigation_started_at" >= "started_at")
    AND ("mitigated_at" IS NULL OR "mitigated_at" >= COALESCE("mitigation_started_at", "started_at"))
    AND ("resolved_at" IS NULL OR "resolved_at" >= COALESCE("mitigated_at", "started_at"))
  ),
  CONSTRAINT "incidents_state_time_check" CHECK (
    ("status" = 'OPEN' AND "mitigated_at" IS NULL AND "resolved_at" IS NULL)
    OR ("status" = 'INVESTIGATING' AND "mitigated_at" IS NULL AND "resolved_at" IS NULL)
    OR ("status" = 'MITIGATED' AND "mitigated_at" IS NOT NULL AND "resolved_at" IS NULL)
    OR ("status" = 'RESOLVED' AND "mitigated_at" IS NOT NULL AND "resolved_at" IS NOT NULL AND "resolution_summary" IS NOT NULL)
  ),
  CONSTRAINT "incidents_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incidents_site_fkey"
    FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incidents_primary_asset_fkey"
    FOREIGN KEY ("organization_id", "site_id", "primary_asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incidents_assigned_to_user_id_fkey"
    FOREIGN KEY ("assigned_to_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incidents_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "incidents_organization_id_reference_key" ON "incidents"("organization_id", "reference");
CREATE UNIQUE INDEX "incidents_scope_id_key" ON "incidents"("organization_id", "site_id", "id");
CREATE INDEX "incidents_site_status_severity_idx" ON "incidents"("organization_id", "site_id", "status", "severity", "started_at" DESC);
CREATE INDEX "incidents_asset_status_time_idx" ON "incidents"("organization_id", "site_id", "primary_asset_id", "status", "started_at" DESC);
CREATE INDEX "incidents_assignee_status_idx" ON "incidents"("organization_id", "assigned_to_user_id", "status");

CREATE TABLE "incident_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "incident_id" UUID NOT NULL,
  "type" "incident_event_type" NOT NULL,
  "source" "incident_event_source" NOT NULL,
  "message" VARCHAR(2000) NOT NULL,
  "metadata" JSONB NOT NULL,
  "actor_user_id" UUID,
  "effective_at" TIMESTAMPTZ(3) NOT NULL,
  "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "incident_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "incident_events_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_events_site_fkey"
    FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_events_incident_fkey"
    FOREIGN KEY ("organization_id", "site_id", "incident_id") REFERENCES "incidents"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "incident_events_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "incident_events_timeline_idx" ON "incident_events"("organization_id", "site_id", "incident_id", "effective_at", "recorded_at", "id");
CREATE INDEX "incident_events_type_time_idx" ON "incident_events"("organization_id", "site_id", "type", "effective_at");

CREATE TABLE "incident_assets" (
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "incident_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "attached_by_user_id" UUID NOT NULL,
  "attached_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "incident_assets_pkey" PRIMARY KEY ("organization_id", "incident_id", "asset_id"),
  CONSTRAINT "incident_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_assets_site_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_assets_incident_fkey" FOREIGN KEY ("organization_id", "site_id", "incident_id") REFERENCES "incidents"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "incident_assets_asset_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_assets_actor_fkey" FOREIGN KEY ("attached_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "incident_assets_asset_time_idx" ON "incident_assets"("organization_id", "site_id", "asset_id", "attached_at");

CREATE TABLE "incident_alerts" (
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "incident_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "alert_id" UUID NOT NULL,
  "attached_by_user_id" UUID NOT NULL,
  "attached_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "incident_alerts_pkey" PRIMARY KEY ("organization_id", "incident_id", "alert_id"),
  CONSTRAINT "incident_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_alerts_site_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_alerts_incident_fkey" FOREIGN KEY ("organization_id", "site_id", "incident_id") REFERENCES "incidents"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "incident_alerts_asset_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_alerts_alert_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "alert_id") REFERENCES "alerts"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_alerts_actor_fkey" FOREIGN KEY ("attached_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "incident_alerts_alert_idx" ON "incident_alerts"("organization_id", "site_id", "alert_id");

CREATE TABLE "incident_work_orders" (
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "incident_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "work_order_id" UUID NOT NULL,
  "linked_by_user_id" UUID NOT NULL,
  "linked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "incident_work_orders_pkey" PRIMARY KEY ("organization_id", "incident_id", "work_order_id"),
  CONSTRAINT "incident_work_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_work_orders_site_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_work_orders_incident_fkey" FOREIGN KEY ("organization_id", "site_id", "incident_id") REFERENCES "incidents"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "incident_work_orders_asset_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_work_orders_work_order_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "work_order_id") REFERENCES "work_orders"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "incident_work_orders_actor_fkey" FOREIGN KEY ("linked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "incident_work_orders_work_order_idx" ON "incident_work_orders"("organization_id", "site_id", "work_order_id");

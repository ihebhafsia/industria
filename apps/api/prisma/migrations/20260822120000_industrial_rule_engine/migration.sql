-- Phase 12: deterministic alert rules, durable alert lifecycle/history, and alert outbox.

CREATE TYPE "alert_severity" AS ENUM ('INFO', 'WARNING', 'HIGH', 'CRITICAL');
CREATE TYPE "alert_status" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED');
CREATE TYPE "alert_scope_type" AS ENUM ('SITE', 'ZONE', 'ASSET_TYPE', 'ASSET');
CREATE TYPE "alert_event_type" AS ENUM (
  'TRIGGERED', 'ACKNOWLEDGED', 'RULE_CONDITION_CHANGED', 'RECOVERY_STARTED', 'RESOLVED'
);
CREATE TYPE "alert_resolution_type" AS ENUM ('AUTO_RECOVERY', 'MANUAL');

CREATE TABLE "alert_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "severity" "alert_severity" NOT NULL,
  "scope_type" "alert_scope_type" NOT NULL,
  "asset_id" UUID,
  "zone_id" UUID,
  "asset_type_id" UUID,
  "metric" VARCHAR(64) NOT NULL,
  "conditions" JSONB NOT NULL,
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "recovery_duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "cooldown_seconds" INTEGER NOT NULL DEFAULT 0,
  "auto_resolve" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_by_user_id" UUID,
  "archived_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "alert_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alert_rules_scope_id_key" UNIQUE ("organization_id", "site_id", "id"),
  CONSTRAINT "alert_rules_name_not_blank_check" CHECK (
    length(btrim("name")) > 0 AND length(btrim("metric")) > 0
  ),
  CONSTRAINT "alert_rules_duration_check" CHECK (
    "duration_seconds" BETWEEN 0 AND 2592000
    AND "recovery_duration_seconds" BETWEEN 0 AND 2592000
    AND "cooldown_seconds" BETWEEN 0 AND 2592000
    AND "version" > 0
  ),
  CONSTRAINT "alert_rules_conditions_object_check" CHECK (jsonb_typeof("conditions") = 'object'),
  CONSTRAINT "alert_rules_scope_shape_check" CHECK (
    ("scope_type" = 'SITE' AND "asset_id" IS NULL AND "zone_id" IS NULL AND "asset_type_id" IS NULL)
    OR ("scope_type" = 'ZONE' AND "asset_id" IS NULL AND "zone_id" IS NOT NULL AND "asset_type_id" IS NULL)
    OR ("scope_type" = 'ASSET_TYPE' AND "asset_id" IS NULL AND "zone_id" IS NULL AND "asset_type_id" IS NOT NULL)
    OR ("scope_type" = 'ASSET' AND "asset_id" IS NOT NULL AND "zone_id" IS NULL AND "asset_type_id" IS NULL)
  ),
  CONSTRAINT "alert_rules_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rules_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rules_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rules_zone_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "zone_id")
    REFERENCES "zones"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rules_asset_type_id_fkey" FOREIGN KEY ("asset_type_id")
    REFERENCES "asset_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rules_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id")
    REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "alert_rules_site_enabled_idx"
  ON "alert_rules"("organization_id", "site_id", "enabled", "archived_at");
CREATE INDEX "alert_rules_asset_idx" ON "alert_rules"("organization_id", "site_id", "asset_id");
CREATE INDEX "alert_rules_zone_idx" ON "alert_rules"("organization_id", "site_id", "zone_id");
CREATE INDEX "alert_rules_asset_type_idx"
  ON "alert_rules"("organization_id", "site_id", "asset_type_id");

CREATE FUNCTION validate_alert_rule_asset_type_scope() RETURNS TRIGGER AS $$
DECLARE
  type_organization_id UUID;
BEGIN
  IF NEW.asset_type_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT organization_id INTO type_organization_id FROM asset_types WHERE id = NEW.asset_type_id;
  IF NOT FOUND OR (type_organization_id IS NOT NULL AND type_organization_id <> NEW.organization_id) THEN
    RAISE EXCEPTION 'alert rule asset type must be global or owned by the same organization';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "alert_rules_asset_type_scope_trigger"
  BEFORE INSERT OR UPDATE OF "organization_id", "asset_type_id" ON "alert_rules"
  FOR EACH ROW EXECUTE FUNCTION validate_alert_rule_asset_type_scope();

CREATE TABLE "alert_rule_metrics" (
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "rule_id" UUID NOT NULL,
  "metric" VARCHAR(64) NOT NULL,

  CONSTRAINT "alert_rule_metrics_pkey" PRIMARY KEY ("organization_id", "site_id", "rule_id", "metric"),
  CONSTRAINT "alert_rule_metrics_metric_not_blank_check" CHECK (length(btrim("metric")) > 0),
  CONSTRAINT "alert_rule_metrics_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rule_metrics_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_rule_metrics_rule_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "rule_id")
    REFERENCES "alert_rules"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "alert_rule_metrics_lookup_idx"
  ON "alert_rule_metrics"("organization_id", "site_id", "metric", "rule_id");

CREATE TABLE "alerts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "rule_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "severity" "alert_severity" NOT NULL,
  "status" "alert_status" NOT NULL DEFAULT 'ACTIVE',
  "title" VARCHAR(240) NOT NULL,
  "message" VARCHAR(1000) NOT NULL,
  "trigger_metric" VARCHAR(64) NOT NULL,
  "trigger_value" DOUBLE PRECISION NOT NULL,
  "trigger_unit" VARCHAR(16) NOT NULL,
  "threshold_snapshot" JSONB NOT NULL,
  "triggered_at" TIMESTAMPTZ(3) NOT NULL,
  "acknowledged_at" TIMESTAMPTZ(3),
  "acknowledged_by_user_id" UUID,
  "resolved_at" TIMESTAMPTZ(3),
  "resolved_by_user_id" UUID,
  "resolution_type" "alert_resolution_type",
  "resolution_note" VARCHAR(1000),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "alerts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alerts_scope_id_key" UNIQUE ("organization_id", "site_id", "asset_id", "id"),
  CONSTRAINT "alerts_version_check" CHECK ("version" > 0),
  CONSTRAINT "alerts_lifecycle_check" CHECK (
    ("status" = 'ACTIVE' AND "acknowledged_at" IS NULL AND "acknowledged_by_user_id" IS NULL AND "resolved_at" IS NULL AND "resolution_type" IS NULL)
    OR ("status" = 'ACKNOWLEDGED' AND "acknowledged_at" IS NOT NULL AND "acknowledged_by_user_id" IS NOT NULL AND "resolved_at" IS NULL AND "resolution_type" IS NULL)
    OR ("status" = 'RESOLVED' AND "resolved_at" IS NOT NULL AND "resolution_type" IS NOT NULL)
  ),
  CONSTRAINT "alerts_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alerts_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alerts_rule_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "rule_id")
    REFERENCES "alert_rules"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alerts_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alerts_acknowledged_by_user_id_fkey" FOREIGN KEY ("acknowledged_by_user_id")
    REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alerts_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id")
    REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "alerts_one_unresolved_rule_asset_key"
  ON "alerts"("organization_id", "rule_id", "asset_id")
  WHERE "status" IN ('ACTIVE', 'ACKNOWLEDGED');
CREATE INDEX "alerts_site_status_severity_idx"
  ON "alerts"("organization_id", "site_id", "status", "severity", "triggered_at" DESC);
CREATE INDEX "alerts_asset_time_idx"
  ON "alerts"("organization_id", "site_id", "asset_id", "triggered_at" DESC);
CREATE INDEX "alerts_rule_asset_status_idx"
  ON "alerts"("organization_id", "rule_id", "asset_id", "status");

CREATE TABLE "alert_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "alert_id" UUID NOT NULL,
  "type" "alert_event_type" NOT NULL,
  "message" VARCHAR(1000),
  "value" DOUBLE PRECISION,
  "metadata" JSONB,
  "actor_user_id" UUID,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "alert_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alert_events_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_events_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_events_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_events_alert_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "alert_id")
    REFERENCES "alerts"("organization_id", "site_id", "asset_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "alert_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id")
    REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "alert_events_timeline_idx"
  ON "alert_events"("organization_id", "alert_id", "occurred_at", "id");

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID,
  "type" VARCHAR(100) NOT NULL,
  "aggregate_type" VARCHAR(80) NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" VARCHAR(500),

  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outbox_events_attempts_check" CHECK ("attempts" >= 0),
  CONSTRAINT "outbox_events_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outbox_events_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "outbox_events_pending_idx"
  ON "outbox_events"("published_at", "available_at", "occurred_at");
CREATE INDEX "outbox_events_aggregate_idx"
  ON "outbox_events"("organization_id", "aggregate_type", "aggregate_id");

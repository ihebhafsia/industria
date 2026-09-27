-- Phase 11: registered MQTT identities, durable telemetry history/latest values, and
-- an independent Asset telemetry projection. PostgreSQL commits remain authoritative.

CREATE TYPE "sensor_type" AS ENUM (
  'TEMPERATURE', 'VIBRATION', 'PRESSURE', 'POWER', 'RUNTIME', 'RPM', 'LEVEL',
  'CURRENT', 'VOLTAGE', 'CYCLE_TIME', 'MACHINE_STATE', 'FAN_SPEED'
);
CREATE TYPE "telemetry_measurement" AS ENUM (
  'CYCLE_TIME', 'TEMPERATURE', 'POWER', 'RUNTIME', 'MACHINE_STATE', 'PRESSURE',
  'VIBRATION', 'RPM', 'INLET_TEMPERATURE', 'OUTLET_TEMPERATURE', 'FAN_SPEED',
  'LEVEL', 'VOLTAGE', 'CURRENT'
);
CREATE TYPE "telemetry_quality" AS ENUM ('GOOD', 'UNCERTAIN', 'BAD');
CREATE TYPE "sensor_health" AS ENUM ('HEALTHY', 'UNCERTAIN', 'BAD', 'STALE', 'NO_DATA');
CREATE TYPE "asset_telemetry_health" AS ENUM ('HEALTHY', 'DEGRADED', 'BAD', 'STALE', 'NO_DATA');

ALTER TABLE "organizations" ADD COLUMN "mqtt_key" VARCHAR(64);
ALTER TABLE "sites" ADD COLUMN "mqtt_key" VARCHAR(64);
ALTER TABLE "assets" ADD COLUMN "mqtt_key" VARCHAR(64);

CREATE UNIQUE INDEX "organizations_mqtt_key_key" ON "organizations"("mqtt_key");
CREATE UNIQUE INDEX "sites_organization_id_mqtt_key_key" ON "sites"("organization_id", "mqtt_key");
CREATE UNIQUE INDEX "assets_organization_id_site_id_mqtt_key_key"
  ON "assets"("organization_id", "site_id", "mqtt_key");

CREATE TABLE "sensors" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "code" VARCHAR(80) NOT NULL,
  "mqtt_key" VARCHAR(64) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "type" "sensor_type" NOT NULL,
  "measurement" "telemetry_measurement" NOT NULL,
  "canonical_unit" VARCHAR(16) NOT NULL,
  "accepted_source_kind" VARCHAR(32) NOT NULL DEFAULT 'simulator',
  "accepted_source_id" VARCHAR(128) NOT NULL DEFAULT 'demo-simulator-01',
  "expected_interval_seconds" INTEGER NOT NULL DEFAULT 1,
  "stale_after_seconds" INTEGER NOT NULL DEFAULT 10,
  "warning_minimum" DOUBLE PRECISION,
  "warning_maximum" DOUBLE PRECISION,
  "fault_minimum" DOUBLE PRECISION,
  "fault_maximum" DOUBLE PRECISION,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "sensors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sensors_scope_code_key" UNIQUE ("organization_id", "site_id", "asset_id", "code"),
  CONSTRAINT "sensors_scope_mqtt_key_key" UNIQUE ("organization_id", "site_id", "asset_id", "mqtt_key"),
  CONSTRAINT "sensors_scope_id_key" UNIQUE ("organization_id", "site_id", "asset_id", "id"),
  CONSTRAINT "sensors_intervals_check" CHECK (
    "expected_interval_seconds" BETWEEN 1 AND 86400
    AND "stale_after_seconds" >= "expected_interval_seconds"
    AND "stale_after_seconds" <= 604800
  ),
  CONSTRAINT "sensors_identity_not_blank_check" CHECK (
    length(btrim("code")) > 0 AND length(btrim("mqtt_key")) > 0
    AND length(btrim("name")) > 0 AND length(btrim("canonical_unit")) > 0
    AND length(btrim("accepted_source_kind")) > 0 AND length(btrim("accepted_source_id")) > 0
  ),
  CONSTRAINT "sensors_threshold_order_check" CHECK (
    ("fault_minimum" IS NULL OR "warning_minimum" IS NULL OR "fault_minimum" <= "warning_minimum")
    AND ("fault_maximum" IS NULL OR "warning_maximum" IS NULL OR "fault_maximum" >= "warning_maximum")
  ),
  CONSTRAINT "sensors_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sensors_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sensors_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "sensors_site_active_idx" ON "sensors"("organization_id", "site_id", "active");

CREATE TABLE "telemetry_readings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "sensor_id" UUID NOT NULL,
  "schema_version" SMALLINT NOT NULL,
  "message_id" UUID NOT NULL,
  "sequence" BIGINT NOT NULL,
  "measurement" "telemetry_measurement" NOT NULL,
  "numeric_value" DOUBLE PRECISION,
  "text_value" VARCHAR(40),
  "canonical_unit" VARCHAR(16) NOT NULL,
  "source_unit" VARCHAR(16) NOT NULL,
  "quality" "telemetry_quality" NOT NULL,
  "source_timestamp" TIMESTAMPTZ(3) NOT NULL,
  "received_at" TIMESTAMPTZ(3) NOT NULL,
  "source_kind" VARCHAR(32) NOT NULL,
  "source_id" VARCHAR(128) NOT NULL,
  "source_epoch_id" VARCHAR(128) NOT NULL,
  "source_scenario" VARCHAR(64),
  "content_hash" CHAR(64) NOT NULL,
  "is_late" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "telemetry_readings_pkey" PRIMARY KEY ("source_timestamp", "id"),
  CONSTRAINT "telemetry_readings_value_check" CHECK (
    (("numeric_value" IS NOT NULL)::integer + ("text_value" IS NOT NULL)::integer) = 1
  ),
  CONSTRAINT "telemetry_readings_sequence_check" CHECK ("sequence" >= 0),
  CONSTRAINT "telemetry_readings_schema_check" CHECK ("schema_version" = 1),
  CONSTRAINT "telemetry_readings_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "telemetry_readings_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "telemetry_readings_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "telemetry_readings_sensor_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "sensor_id")
    REFERENCES "sensors"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
) PARTITION BY RANGE ("source_timestamp");

CREATE TABLE "telemetry_readings_2026_08" PARTITION OF "telemetry_readings"
  FOR VALUES FROM ('2026-08-01T00:00:00Z') TO ('2026-09-01T00:00:00Z');
CREATE TABLE "telemetry_readings_2026_09" PARTITION OF "telemetry_readings"
  FOR VALUES FROM ('2026-09-01T00:00:00Z') TO ('2026-10-01T00:00:00Z');
CREATE TABLE "telemetry_readings_default" PARTITION OF "telemetry_readings" DEFAULT;

CREATE INDEX "telemetry_readings_sensor_time_idx"
  ON "telemetry_readings"("organization_id", "sensor_id", "source_timestamp" DESC);
CREATE INDEX "telemetry_readings_asset_time_idx"
  ON "telemetry_readings"("organization_id", "site_id", "asset_id", "source_timestamp" DESC);
CREATE INDEX "telemetry_readings_message_idx"
  ON "telemetry_readings"("organization_id", "sensor_id", "message_id");
CREATE INDEX "telemetry_readings_source_time_brin_idx"
  ON "telemetry_readings" USING BRIN ("source_timestamp");

CREATE TABLE "sensor_latest_values" (
  "sensor_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "reading_id" UUID NOT NULL,
  "measurement" "telemetry_measurement" NOT NULL,
  "numeric_value" DOUBLE PRECISION,
  "text_value" VARCHAR(40),
  "canonical_unit" VARCHAR(16) NOT NULL,
  "quality" "telemetry_quality" NOT NULL,
  "health" "sensor_health" NOT NULL,
  "sequence" BIGINT NOT NULL,
  "source_timestamp" TIMESTAMPTZ(3) NOT NULL,
  "received_at" TIMESTAMPTZ(3) NOT NULL,
  "source_epoch_id" VARCHAR(128) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "sensor_latest_values_pkey" PRIMARY KEY ("sensor_id"),
  CONSTRAINT "sensor_latest_values_scope_sensor_key" UNIQUE ("organization_id", "site_id", "asset_id", "sensor_id"),
  CONSTRAINT "sensor_latest_values_value_check" CHECK (
    (("numeric_value" IS NOT NULL)::integer + ("text_value" IS NOT NULL)::integer) = 1
  ),
  CONSTRAINT "sensor_latest_values_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sensor_latest_values_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sensor_latest_values_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sensor_latest_values_sensor_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "sensor_id")
    REFERENCES "sensors"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "sensor_latest_values_asset_idx"
  ON "sensor_latest_values"("organization_id", "site_id", "asset_id");

CREATE TABLE "asset_telemetry_states" (
  "asset_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "telemetry_health" "asset_telemetry_health" NOT NULL DEFAULT 'NO_DATA',
  "derived_operational_status" "operational_status",
  "reason" VARCHAR(500) NOT NULL,
  "calculated_at" TIMESTAMPTZ(3) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,

  CONSTRAINT "asset_telemetry_states_pkey" PRIMARY KEY ("asset_id"),
  CONSTRAINT "asset_telemetry_states_scope_asset_key" UNIQUE ("organization_id", "site_id", "asset_id"),
  CONSTRAINT "asset_telemetry_states_version_check" CHECK ("version" > 0),
  CONSTRAINT "asset_telemetry_states_reason_check" CHECK (length(btrim("reason")) > 0),
  CONSTRAINT "asset_telemetry_states_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "asset_telemetry_states_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "asset_telemetry_states_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id")
    REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "asset_telemetry_states_site_health_idx"
  ON "asset_telemetry_states"("organization_id", "site_id", "telemetry_health");

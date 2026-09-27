CREATE TYPE "energy_bucket_type" AS ENUM ('QUARTER_HOUR', 'HOUR', 'DAY', 'MONTH');

CREATE TABLE "energy_aggregates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "zone_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "bucket_type" "energy_bucket_type" NOT NULL,
    "bucket_start" TIMESTAMPTZ(3) NOT NULL,
    "bucket_end" TIMESTAMPTZ(3) NOT NULL,
    "energy_kwh" DECIMAL(18,6) NOT NULL,
    "avg_power_kw" DECIMAL(18,6) NOT NULL,
    "max_power_kw" DECIMAL(18,6) NOT NULL,
    "sample_count" INTEGER NOT NULL,
    "good_sample_count" INTEGER NOT NULL,
    "uncertain_sample_count" INTEGER NOT NULL,
    "bad_sample_count" INTEGER NOT NULL,
    "gap_count" INTEGER NOT NULL,
    "covered_seconds" INTEGER NOT NULL,
    "expected_seconds" INTEGER NOT NULL,
    "coverage_ratio" DECIMAL(7,6) NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "energy_aggregates_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "energy_aggregates_bucket_order_check" CHECK ("bucket_end" > "bucket_start"),
    CONSTRAINT "energy_aggregates_values_check" CHECK (
      "energy_kwh" >= 0 AND "avg_power_kw" >= 0 AND "max_power_kw" >= 0
    ),
    CONSTRAINT "energy_aggregates_counts_check" CHECK (
      "sample_count" >= 0 AND "good_sample_count" >= 0 AND
      "uncertain_sample_count" >= 0 AND "bad_sample_count" >= 0 AND
      "gap_count" >= 0 AND "covered_seconds" >= 0 AND "expected_seconds" > 0
    ),
    CONSTRAINT "energy_aggregates_quality_count_check" CHECK (
      "good_sample_count" + "uncertain_sample_count" + "bad_sample_count" <= "sample_count"
    ),
    CONSTRAINT "energy_aggregates_coverage_check" CHECK (
      "coverage_ratio" >= 0 AND "coverage_ratio" <= 1 AND
      "covered_seconds" <= "expected_seconds"
    )
);

CREATE UNIQUE INDEX "energy_aggregates_asset_bucket_key"
  ON "energy_aggregates"("organization_id", "site_id", "asset_id", "bucket_type", "bucket_start");
CREATE INDEX "energy_aggregates_site_bucket_idx"
  ON "energy_aggregates"("organization_id", "site_id", "bucket_type", "bucket_start");
CREATE INDEX "energy_aggregates_zone_bucket_idx"
  ON "energy_aggregates"("organization_id", "site_id", "zone_id", "bucket_type", "bucket_start");
CREATE INDEX "energy_aggregates_asset_time_idx"
  ON "energy_aggregates"("organization_id", "site_id", "asset_id", "bucket_type", "bucket_start");

ALTER TABLE "energy_aggregates"
  ADD CONSTRAINT "energy_aggregates_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "energy_aggregates"
  ADD CONSTRAINT "energy_aggregates_site_scope_fkey"
  FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "energy_aggregates"
  ADD CONSTRAINT "energy_aggregates_zone_scope_fkey"
  FOREIGN KEY ("organization_id", "site_id", "zone_id") REFERENCES "zones"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "energy_aggregates"
  ADD CONSTRAINT "energy_aggregates_asset_scope_fkey"
  FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

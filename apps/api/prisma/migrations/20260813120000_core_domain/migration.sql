-- Phase 3 core identity, tenant, spatial, and asset domain.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "membership_status" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REVOKED');
CREATE TYPE "asset_category" AS ENUM ('PRODUCTION', 'UTILITIES', 'STORAGE', 'FACILITY');
CREATE TYPE "operational_status" AS ENUM ('RUNNING', 'STOPPED', 'WARNING', 'FAULT', 'MAINTENANCE', 'OFFLINE');
CREATE TYPE "criticality" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(320) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(160) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "membership_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "location_name" VARCHAR(200),
    "timezone" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sites_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sites_timezone_not_blank" CHECK (length(btrim("timezone")) > 0)
);

CREATE TABLE "zones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "zones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "asset_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "category" "asset_category" NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "asset_types_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "zone_id" UUID NOT NULL,
    "asset_type_id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "manufacturer" VARCHAR(120),
    "model" VARCHAR(120),
    "serial_number" VARCHAR(120),
    "operational_status" "operational_status" NOT NULL DEFAULT 'OFFLINE',
    "criticality" "criticality" NOT NULL DEFAULT 'MEDIUM',
    "commissioned_at" TIMESTAMPTZ(3),
    "model_3d_id" VARCHAR(160),
    "position_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rotation_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rotation_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rotation_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "scale_x" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "scale_y" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "scale_z" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assets_scale_positive" CHECK ("scale_x" > 0 AND "scale_y" > 0 AND "scale_z" > 0)
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE UNIQUE INDEX "memberships_organization_id_user_id_key" ON "memberships"("organization_id", "user_id");
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");
CREATE UNIQUE INDEX "sites_organization_id_code_key" ON "sites"("organization_id", "code");
CREATE UNIQUE INDEX "sites_organization_id_id_key" ON "sites"("organization_id", "id");
CREATE INDEX "sites_organization_id_created_at_id_idx" ON "sites"("organization_id", "created_at", "id");
CREATE UNIQUE INDEX "zones_organization_id_site_id_code_key" ON "zones"("organization_id", "site_id", "code");
CREATE UNIQUE INDEX "zones_organization_id_site_id_id_key" ON "zones"("organization_id", "site_id", "id");
CREATE INDEX "zones_organization_id_site_id_created_at_id_idx" ON "zones"("organization_id", "site_id", "created_at", "id");
CREATE UNIQUE INDEX "asset_types_global_code_key" ON "asset_types"("code") WHERE "organization_id" IS NULL;
CREATE UNIQUE INDEX "asset_types_organization_id_code_key" ON "asset_types"("organization_id", "code") WHERE "organization_id" IS NOT NULL;
CREATE INDEX "asset_types_organization_id_category_idx" ON "asset_types"("organization_id", "category");
CREATE UNIQUE INDEX "assets_organization_id_site_id_code_key" ON "assets"("organization_id", "site_id", "code");
CREATE UNIQUE INDEX "assets_organization_id_site_id_model_3d_id_key" ON "assets"("organization_id", "site_id", "model_3d_id");
CREATE INDEX "assets_organization_id_site_id_zone_id_idx" ON "assets"("organization_id", "site_id", "zone_id");
CREATE INDEX "assets_organization_id_asset_type_id_idx" ON "assets"("organization_id", "asset_type_id");
CREATE INDEX "assets_organization_id_serial_number_idx" ON "assets"("organization_id", "serial_number");
CREATE INDEX "assets_organization_id_site_id_created_at_id_idx" ON "assets"("organization_id", "site_id", "created_at", "id");

ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sites" ADD CONSTRAINT "sites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "zones" ADD CONSTRAINT "zones_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "zones" ADD CONSTRAINT "zones_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asset_types" ADD CONSTRAINT "asset_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assets" ADD CONSTRAINT "assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assets" ADD CONSTRAINT "assets_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assets" ADD CONSTRAINT "assets_organization_id_site_id_zone_id_fkey" FOREIGN KEY ("organization_id", "site_id", "zone_id") REFERENCES "zones"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assets" ADD CONSTRAINT "assets_asset_type_id_fkey" FOREIGN KEY ("asset_type_id") REFERENCES "asset_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An Asset may use a platform type (organization_id IS NULL) or a custom type owned by its tenant.
CREATE FUNCTION "enforce_asset_type_scope"() RETURNS TRIGGER AS $$
DECLARE
    type_organization_id UUID;
BEGIN
    SELECT "organization_id" INTO type_organization_id
    FROM "asset_types"
    WHERE "id" = NEW."asset_type_id";

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    IF type_organization_id IS NOT NULL AND type_organization_id <> NEW."organization_id" THEN
        RAISE EXCEPTION 'asset type organization does not match asset organization'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "assets_asset_type_scope_check"
BEFORE INSERT OR UPDATE OF "organization_id", "asset_type_id" ON "assets"
FOR EACH ROW EXECUTE FUNCTION "enforce_asset_type_scope"();

CREATE FUNCTION "protect_asset_type_scope_change"() RETURNS TRIGGER AS $$
BEGIN
    IF NEW."organization_id" IS NOT NULL AND EXISTS (
        SELECT 1 FROM "assets"
        WHERE "asset_type_id" = NEW."id"
          AND "organization_id" <> NEW."organization_id"
    ) THEN
        RAISE EXCEPTION 'asset type organization conflicts with existing assets'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "asset_types_scope_change_check"
BEFORE UPDATE OF "organization_id" ON "asset_types"
FOR EACH ROW EXECUTE FUNCTION "protect_asset_type_scope_change"();

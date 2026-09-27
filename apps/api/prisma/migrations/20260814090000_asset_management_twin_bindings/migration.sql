-- Phase 7: Asset lifecycle/concurrency and database-owned procedural Twin placement.
ALTER TABLE "assets"
    ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "archived_at" TIMESTAMPTZ(3),
    ADD COLUMN "archive_reason" VARCHAR(500);

ALTER TABLE "assets"
    ADD CONSTRAINT "assets_version_positive" CHECK ("version" > 0),
    ADD CONSTRAINT "assets_archive_reason_consistent" CHECK (
        ("archived_at" IS NULL AND "archive_reason" IS NULL)
        OR ("archived_at" IS NOT NULL AND "archive_reason" IS NOT NULL AND length(btrim("archive_reason")) > 0)
    ),
    ADD CONSTRAINT "assets_organization_id_site_id_id_key" UNIQUE ("organization_id", "site_id", "id");

CREATE TABLE "twin_scenes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "twin_scenes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "twin_scenes_name_not_blank" CHECK (length(btrim("name")) > 0),
    CONSTRAINT "twin_scenes_version_positive" CHECK ("version" > 0),
    CONSTRAINT "twin_scenes_organization_id_site_id_key" UNIQUE ("organization_id", "site_id"),
    CONSTRAINT "twin_scenes_organization_id_site_id_id_key" UNIQUE ("organization_id", "site_id", "id"),
    CONSTRAINT "twin_scenes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "twin_scenes_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "twin_asset_bindings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "scene_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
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
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "twin_asset_bindings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "twin_asset_bindings_version_positive" CHECK ("version" > 0),
    CONSTRAINT "twin_asset_bindings_transform_bounds" CHECK (
        "position_x" BETWEEN -10000 AND 10000 AND
        "position_y" BETWEEN -10000 AND 10000 AND
        "position_z" BETWEEN -10000 AND 10000 AND
        "rotation_x" BETWEEN -100000 AND 100000 AND
        "rotation_y" BETWEEN -100000 AND 100000 AND
        "rotation_z" BETWEEN -100000 AND 100000 AND
        "scale_x" BETWEEN 0.01 AND 100 AND
        "scale_y" BETWEEN 0.01 AND 100 AND
        "scale_z" BETWEEN 0.01 AND 100
    ),
    CONSTRAINT "twin_asset_bindings_organization_id_site_id_asset_id_key" UNIQUE ("organization_id", "site_id", "asset_id"),
    CONSTRAINT "twin_asset_bindings_organization_id_site_id_model_3d_id_key" UNIQUE ("organization_id", "site_id", "model_3d_id"),
    CONSTRAINT "twin_asset_bindings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "twin_asset_bindings_organization_id_site_id_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "twin_asset_bindings_organization_id_site_id_scene_id_fkey" FOREIGN KEY ("organization_id", "site_id", "scene_id") REFERENCES "twin_scenes"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "twin_asset_bindings_organization_id_site_id_asset_id_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "twin_asset_bindings_organization_id_site_id_scene_id_idx"
    ON "twin_asset_bindings"("organization_id", "site_id", "scene_id");

INSERT INTO "twin_scenes" ("organization_id", "site_id", "name", "version", "updated_at")
SELECT "organization_id", "id", "name" || ' procedural layout', 1, CURRENT_TIMESTAMP
FROM "sites";

INSERT INTO "twin_asset_bindings" (
    "organization_id", "site_id", "scene_id", "asset_id", "model_3d_id",
    "position_x", "position_y", "position_z", "rotation_x", "rotation_y", "rotation_z",
    "scale_x", "scale_y", "scale_z", "version", "updated_at"
)
SELECT
    asset."organization_id", asset."site_id", scene."id", asset."id", asset."model_3d_id",
    asset."position_x", asset."position_y", asset."position_z",
    asset."rotation_x", asset."rotation_y", asset."rotation_z",
    asset."scale_x", asset."scale_y", asset."scale_z", 1, CURRENT_TIMESTAMP
FROM "assets" asset
JOIN "twin_scenes" scene
  ON scene."organization_id" = asset."organization_id" AND scene."site_id" = asset."site_id";

DROP INDEX "assets_organization_id_site_id_model_3d_id_key";
ALTER TABLE "assets"
    DROP COLUMN "model_3d_id",
    DROP COLUMN "position_x",
    DROP COLUMN "position_y",
    DROP COLUMN "position_z",
    DROP COLUMN "rotation_x",
    DROP COLUMN "rotation_y",
    DROP COLUMN "rotation_z",
    DROP COLUMN "scale_x",
    DROP COLUMN "scale_y",
    DROP COLUMN "scale_z";

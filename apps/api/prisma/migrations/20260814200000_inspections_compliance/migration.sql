-- Phase 9: configurable inspections, recurrence snapshots, and compliance evidence.

CREATE TYPE "inspection_type_category" AS ENUM ('PERIODIC_CONTROL', 'VERIFICATION', 'REQUALIFICATION', 'INTERNAL_INSPECTION');
CREATE TYPE "inspection_frequency_unit" AS ENUM ('DAY', 'MONTH', 'YEAR');
CREATE TYPE "inspection_recurrence_basis" AS ENUM ('COMPLETION_DATE', 'PREVIOUS_DUE_DATE');
CREATE TYPE "inspection_type_status" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE "inspection_status" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "inspection_result" AS ENUM ('COMPLIANT', 'COMPLIANT_WITH_OBSERVATION', 'NON_COMPLIANT', 'TO_SCHEDULE', 'OUT_OF_SERVICE');
CREATE TYPE "compliance_document_type" AS ENUM ('CERTIFICATE', 'INSPECTION_REPORT', 'PERMIT', 'CALIBRATION_RECORD', 'DECLARATION', 'OTHER');
CREATE TYPE "document_source" AS ENUM ('UPLOAD', 'EXTERNAL_REFERENCE');
CREATE TYPE "document_version_status" AS ENUM ('PENDING', 'AVAILABLE', 'FAILED');
CREATE TYPE "compliance_verification_status" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'SUPERSEDED');

CREATE TABLE "inspection_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" "inspection_type_category" NOT NULL,
    "description" TEXT,
    "regulatory_basis" TEXT,
    "frequency_value" INTEGER NOT NULL,
    "frequency_unit" "inspection_frequency_unit" NOT NULL,
    "recurrence_basis" "inspection_recurrence_basis" NOT NULL DEFAULT 'COMPLETION_DATE',
    "due_soon_days" INTEGER NOT NULL DEFAULT 30,
    "warning_days" INTEGER NOT NULL DEFAULT 60,
    "evidence_required" BOOLEAN NOT NULL DEFAULT false,
    "checklist_template" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "status" "inspection_type_status" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inspection_types_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inspection_types_frequency_check" CHECK ("frequency_value" BETWEEN 1 AND 36500),
    CONSTRAINT "inspection_types_deadline_policy_check" CHECK ("due_soon_days" >= 0 AND "warning_days" > "due_soon_days" AND "warning_days" <= 36500),
    CONSTRAINT "inspection_types_version_check" CHECK ("version" > 0),
    CONSTRAINT "inspection_types_checklist_array_check" CHECK (jsonb_typeof("checklist_template") = 'array')
);

CREATE TABLE "inspections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "inspection_type_id" UUID NOT NULL,
    "inspection_type_version" INTEGER NOT NULL,
    "definition_snapshot" JSONB NOT NULL,
    "status" "inspection_status" NOT NULL DEFAULT 'SCHEDULED',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "result" "inspection_result",
    "observations" TEXT,
    "checklist" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "inspector_membership_id" UUID,
    "created_by_membership_id" UUID,
    "cancellation_reason" VARCHAR(1000),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inspections_version_check" CHECK ("version" > 0 AND "inspection_type_version" > 0),
    CONSTRAINT "inspections_checklist_array_check" CHECK (jsonb_typeof("checklist") = 'array'),
    CONSTRAINT "inspections_lifecycle_check" CHECK (
      ("status" = 'SCHEDULED' AND "completed_at" IS NULL AND "result" IS NULL AND "cancellation_reason" IS NULL)
      OR ("status" = 'COMPLETED' AND "completed_at" IS NOT NULL AND "result" IS NOT NULL AND "inspector_membership_id" IS NOT NULL AND "cancellation_reason" IS NULL)
      OR ("status" = 'CANCELLED' AND "completed_at" IS NULL AND "result" IS NULL AND length(btrim("cancellation_reason")) > 0)
    )
);

CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "document_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "source" "document_source" NOT NULL,
    "status" "document_version_status" NOT NULL DEFAULT 'PENDING',
    "object_key" VARCHAR(500),
    "external_url" VARCHAR(2048),
    "original_filename" VARCHAR(255),
    "media_type" VARCHAR(120),
    "size_bytes" INTEGER,
    "sha256" CHAR(64),
    "uploaded_by_membership_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "available_at" TIMESTAMPTZ(3),

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "document_versions_number_check" CHECK ("version_number" > 0),
    CONSTRAINT "document_versions_size_check" CHECK ("size_bytes" IS NULL OR "size_bytes" BETWEEN 1 AND 26214400),
    CONSTRAINT "document_versions_source_check" CHECK (
      ("source" = 'UPLOAD' AND "object_key" IS NOT NULL AND "external_url" IS NULL AND "original_filename" IS NOT NULL AND "media_type" IS NOT NULL AND "size_bytes" IS NOT NULL AND "sha256" IS NOT NULL)
      OR ("source" = 'EXTERNAL_REFERENCE' AND "object_key" IS NULL AND "external_url" IS NOT NULL)
    ),
    CONSTRAINT "document_versions_availability_check" CHECK (
      ("status" = 'AVAILABLE' AND "available_at" IS NOT NULL)
      OR ("status" <> 'AVAILABLE' AND "available_at" IS NULL)
    )
);

CREATE TABLE "compliance_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "inspection_id" UUID NOT NULL,
    "document_version_id" UUID NOT NULL,
    "document_type" "compliance_document_type" NOT NULL,
    "issuer" VARCHAR(200),
    "reference_number" VARCHAR(120),
    "issued_at" TIMESTAMPTZ(3),
    "effective_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),
    "verification_status" "compliance_verification_status" NOT NULL DEFAULT 'PENDING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "compliance_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "compliance_documents_version_check" CHECK ("version" > 0),
    CONSTRAINT "compliance_documents_dates_check" CHECK ("expires_at" IS NULL OR "effective_at" IS NULL OR "expires_at" > "effective_at")
);

CREATE UNIQUE INDEX "inspection_types_organization_id_code_key" ON "inspection_types"("organization_id", "code");
CREATE UNIQUE INDEX "inspection_types_organization_id_id_key" ON "inspection_types"("organization_id", "id");
CREATE INDEX "inspection_types_organization_id_status_category_idx" ON "inspection_types"("organization_id", "status", "category");

CREATE UNIQUE INDEX "inspections_scope_id_key" ON "inspections"("organization_id", "site_id", "asset_id", "id");
CREATE INDEX "inspections_status_due_idx" ON "inspections"("organization_id", "site_id", "status", "due_at", "id");
CREATE INDEX "inspections_asset_history_idx" ON "inspections"("organization_id", "site_id", "asset_id", "completed_at", "id");
CREATE INDEX "inspections_type_status_idx" ON "inspections"("organization_id", "inspection_type_id", "status");
CREATE UNIQUE INDEX "inspections_one_scheduled_requirement_key"
  ON "inspections"("organization_id", "site_id", "asset_id", "inspection_type_id")
  WHERE "status" = 'SCHEDULED';

CREATE UNIQUE INDEX "documents_organization_id_id_key" ON "documents"("organization_id", "id");
CREATE INDEX "documents_organization_id_created_at_id_idx" ON "documents"("organization_id", "created_at", "id");

CREATE UNIQUE INDEX "document_versions_document_version_key" ON "document_versions"("organization_id", "document_id", "version_number");
CREATE UNIQUE INDEX "document_versions_organization_id_id_key" ON "document_versions"("organization_id", "id");
CREATE UNIQUE INDEX "document_versions_organization_id_object_key_key" ON "document_versions"("organization_id", "object_key");
CREATE INDEX "document_versions_status_created_at_idx" ON "document_versions"("organization_id", "status", "created_at");

CREATE UNIQUE INDEX "compliance_documents_document_version_id_key" ON "compliance_documents"("document_version_id");
CREATE UNIQUE INDEX "compliance_documents_document_version_scope_key" ON "compliance_documents"("organization_id", "document_version_id");
CREATE INDEX "compliance_documents_asset_expiry_idx" ON "compliance_documents"("organization_id", "site_id", "asset_id", "expires_at");
CREATE INDEX "compliance_documents_inspection_idx" ON "compliance_documents"("organization_id", "site_id", "inspection_id");

ALTER TABLE "inspection_types" ADD CONSTRAINT "inspection_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "inspections" ADD CONSTRAINT "inspections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_type_scope_fkey" FOREIGN KEY ("organization_id", "inspection_type_id") REFERENCES "inspection_types"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_inspector_fkey" FOREIGN KEY ("organization_id", "inspector_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_creator_fkey" FOREIGN KEY ("organization_id", "created_by_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_scope_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_uploader_fkey" FOREIGN KEY ("organization_id", "uploaded_by_membership_id") REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "compliance_documents" ADD CONSTRAINT "compliance_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "compliance_documents" ADD CONSTRAINT "compliance_documents_site_scope_fkey" FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "compliance_documents" ADD CONSTRAINT "compliance_documents_asset_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id") REFERENCES "assets"("organization_id", "site_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "compliance_documents" ADD CONSTRAINT "compliance_documents_inspection_scope_fkey" FOREIGN KEY ("organization_id", "site_id", "asset_id", "inspection_id") REFERENCES "inspections"("organization_id", "site_id", "asset_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "compliance_documents" ADD CONSTRAINT "compliance_documents_document_version_scope_fkey" FOREIGN KEY ("organization_id", "document_version_id") REFERENCES "document_versions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

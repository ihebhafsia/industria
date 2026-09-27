-- Phase 4 local authentication, rotating sessions, tenant RBAC, site scopes, and auth audit events.
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'DISABLED');
CREATE TYPE "identity_provider" AS ENUM ('LOCAL');
CREATE TYPE "role" AS ENUM ('OWNER', 'PLANT_MANAGER', 'MAINTENANCE_MANAGER', 'TECHNICIAN', 'HSE_COMPLIANCE', 'VIEWER');
CREATE TYPE "audit_outcome" AS ENUM ('SUCCESS', 'FAILURE', 'DENIED');

ALTER TABLE "users"
    ADD COLUMN "status" "user_status" NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE "memberships"
    ADD COLUMN "all_sites" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "memberships_organization_id_id_key"
    ON "memberships"("organization_id", "id");

CREATE TABLE "user_identities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "provider" "identity_provider" NOT NULL,
    "provider_subject" VARCHAR(320) NOT NULL,
    "password_hash" TEXT,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_identities_provider_subject_not_blank" CHECK (length(btrim("provider_subject")) > 0),
    CONSTRAINT "user_identities_local_password_required" CHECK ("provider" <> 'LOCAL' OR "password_hash" IS NOT NULL)
);

CREATE UNIQUE INDEX "user_identities_provider_subject_key"
    ON "user_identities"("provider", "provider_subject");
CREATE UNIQUE INDEX "user_identities_provider_user_id_key"
    ON "user_identities"("provider", "user_id");
CREATE INDEX "user_identities_user_id_idx" ON "user_identities"("user_id");

CREATE TABLE "membership_roles" (
    "organization_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "role" "role" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "membership_roles_pkey" PRIMARY KEY ("organization_id", "membership_id", "role")
);

CREATE INDEX "membership_roles_membership_id_idx" ON "membership_roles"("membership_id");

CREATE TABLE "membership_site_scopes" (
    "organization_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "membership_site_scopes_pkey" PRIMARY KEY ("organization_id", "membership_id", "site_id")
);

CREATE INDEX "membership_site_scopes_organization_id_site_id_idx"
    ON "membership_site_scopes"("organization_id", "site_id");

CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL,
    "idle_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "absolute_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoke_reason" VARCHAR(80),
    "ip_address_hash" CHAR(64),
    "user_agent_hash" CHAR(64),
    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "auth_sessions_expiry_order" CHECK ("last_used_at" <= "idle_expires_at" AND "idle_expires_at" <= "absolute_expires_at"),
    CONSTRAINT "auth_sessions_revocation_complete" CHECK (("revoked_at" IS NULL AND "revoke_reason" IS NULL) OR ("revoked_at" IS NOT NULL AND "revoke_reason" IS NOT NULL))
);

CREATE INDEX "auth_sessions_user_id_active_idx"
    ON "auth_sessions"("user_id", "revoked_at", "absolute_expires_at");

CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "replaced_by_token_id" UUID,
    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refresh_tokens_hash_format" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "refresh_tokens_expiry_after_creation" CHECK ("expires_at" > "created_at")
);

CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE UNIQUE INDEX "refresh_tokens_replaced_by_token_id_key" ON "refresh_tokens"("replaced_by_token_id");
CREATE INDEX "refresh_tokens_session_id_created_at_idx" ON "refresh_tokens"("session_id", "created_at");

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "actor_user_id" UUID,
    "auth_session_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "outcome" "audit_outcome" NOT NULL,
    "target_type" VARCHAR(80),
    "target_id" VARCHAR(160),
    "correlation_id" UUID,
    "ip_address_hash" CHAR(64),
    "user_agent_hash" CHAR(64),
    "metadata" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_logs_action_not_blank" CHECK (length(btrim("action")) > 0)
);

CREATE INDEX "audit_logs_organization_id_occurred_at_id_idx"
    ON "audit_logs"("organization_id", "occurred_at", "id");
CREATE INDEX "audit_logs_actor_user_id_occurred_at_idx"
    ON "audit_logs"("actor_user_id", "occurred_at");
CREATE INDEX "audit_logs_action_occurred_at_idx" ON "audit_logs"("action", "occurred_at");

ALTER TABLE "user_identities"
    ADD CONSTRAINT "user_identities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "membership_roles"
    ADD CONSTRAINT "membership_roles_organization_id_membership_id_fkey"
    FOREIGN KEY ("organization_id", "membership_id")
    REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "membership_site_scopes"
    ADD CONSTRAINT "membership_site_scopes_organization_id_membership_id_fkey"
    FOREIGN KEY ("organization_id", "membership_id")
    REFERENCES "memberships"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "membership_site_scopes"
    ADD CONSTRAINT "membership_site_scopes_organization_id_site_id_fkey"
    FOREIGN KEY ("organization_id", "site_id")
    REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "auth_sessions"
    ADD CONSTRAINT "auth_sessions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "refresh_tokens"
    ADD CONSTRAINT "refresh_tokens_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "refresh_tokens"
    ADD CONSTRAINT "refresh_tokens_replaced_by_token_id_fkey"
    FOREIGN KEY ("replaced_by_token_id") REFERENCES "refresh_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_auth_session_id_fkey"
    FOREIGN KEY ("auth_session_id") REFERENCES "auth_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A membership is either organization-wide or explicitly site-scoped, never both.
CREATE FUNCTION "enforce_membership_site_scope_mode"() RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "memberships"
        WHERE "organization_id" = NEW."organization_id"
          AND "id" = NEW."membership_id"
          AND "all_sites" = true
    ) THEN
        RAISE EXCEPTION 'all-sites membership cannot have explicit site scopes'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "membership_site_scopes_mode_check"
BEFORE INSERT OR UPDATE ON "membership_site_scopes"
FOR EACH ROW EXECUTE FUNCTION "enforce_membership_site_scope_mode"();

CREATE FUNCTION "protect_membership_all_sites_change"() RETURNS TRIGGER AS $$
BEGIN
    IF NEW."all_sites" = true AND EXISTS (
        SELECT 1 FROM "membership_site_scopes"
        WHERE "organization_id" = NEW."organization_id"
          AND "membership_id" = NEW."id"
    ) THEN
        RAISE EXCEPTION 'membership with explicit site scopes cannot be organization-wide'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "memberships_all_sites_mode_check"
BEFORE UPDATE OF "all_sites" ON "memberships"
FOR EACH ROW EXECUTE FUNCTION "protect_membership_all_sites_change"();

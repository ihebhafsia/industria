CREATE TYPE "ai_message_role" AS ENUM ('USER', 'ASSISTANT');

ALTER TABLE "memberships"
ADD CONSTRAINT "memberships_scope_user_key"
UNIQUE ("organization_id", "id", "user_id");

CREATE TABLE "ai_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "role_snapshot" JSONB NOT NULL,
    "interface_context" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ai_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "site_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "ai_message_role" NOT NULL,
    "content" TEXT NOT NULL,
    "response" JSONB,
    "provider" VARCHAR(80),
    "model" VARCHAR(200),
    "tool_names" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ai_conversations_scope_id_key"
ON "ai_conversations"("organization_id", "site_id", "id");

CREATE INDEX "ai_conversations_user_updated_idx"
ON "ai_conversations"("organization_id", "site_id", "user_id", "updated_at" DESC, "id");

CREATE INDEX "ai_messages_conversation_time_idx"
ON "ai_messages"("organization_id", "site_id", "conversation_id", "created_at", "id");

ALTER TABLE "ai_conversations"
ADD CONSTRAINT "ai_conversations_organization_id_fkey"
FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_conversations"
ADD CONSTRAINT "ai_conversations_site_fkey"
FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_conversations"
ADD CONSTRAINT "ai_conversations_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_conversations"
ADD CONSTRAINT "ai_conversations_membership_fkey"
FOREIGN KEY ("organization_id", "membership_id", "user_id") REFERENCES "memberships"("organization_id", "id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_messages"
ADD CONSTRAINT "ai_messages_organization_id_fkey"
FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_messages"
ADD CONSTRAINT "ai_messages_site_fkey"
FOREIGN KEY ("organization_id", "site_id") REFERENCES "sites"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ai_messages"
ADD CONSTRAINT "ai_messages_conversation_fkey"
FOREIGN KEY ("organization_id", "site_id", "conversation_id") REFERENCES "ai_conversations"("organization_id", "site_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

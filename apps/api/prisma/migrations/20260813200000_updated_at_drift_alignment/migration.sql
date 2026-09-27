-- Align reviewed SQL migrations with Prisma @updatedAt ownership.
-- Prisma supplies updated_at on insert/update; database defaults would hide non-Prisma writes.
ALTER TABLE "users" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "user_identities" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "organizations" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "memberships" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "sites" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "zones" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "asset_types" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "assets" ALTER COLUMN "updated_at" DROP DEFAULT;

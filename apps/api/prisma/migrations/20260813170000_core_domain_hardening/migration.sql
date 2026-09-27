-- Keep business identifiers usable and prevent AssetType tenant ownership from changing after creation.
ALTER TABLE "users"
    ADD CONSTRAINT "users_email_not_blank" CHECK (length(btrim("email")) > 0),
    ADD CONSTRAINT "users_display_name_not_blank" CHECK (length(btrim("display_name")) > 0);

ALTER TABLE "organizations"
    ADD CONSTRAINT "organizations_name_not_blank" CHECK (length(btrim("name")) > 0),
    ADD CONSTRAINT "organizations_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');

ALTER TABLE "sites"
    ADD CONSTRAINT "sites_name_not_blank" CHECK (length(btrim("name")) > 0),
    ADD CONSTRAINT "sites_code_format" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]*$');

ALTER TABLE "zones"
    ADD CONSTRAINT "zones_name_not_blank" CHECK (length(btrim("name")) > 0),
    ADD CONSTRAINT "zones_code_format" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]*$');

ALTER TABLE "asset_types"
    ADD CONSTRAINT "asset_types_name_not_blank" CHECK (length(btrim("name")) > 0),
    ADD CONSTRAINT "asset_types_code_format" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]*$');

ALTER TABLE "assets"
    ADD CONSTRAINT "assets_name_not_blank" CHECK (length(btrim("name")) > 0),
    ADD CONSTRAINT "assets_code_format" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]*$');

CREATE OR REPLACE FUNCTION "protect_asset_type_scope_change"() RETURNS TRIGGER AS $$
BEGIN
    IF NEW."organization_id" IS DISTINCT FROM OLD."organization_id" THEN
        RAISE EXCEPTION 'asset type organization ownership is immutable'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

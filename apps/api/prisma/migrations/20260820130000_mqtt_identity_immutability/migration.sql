-- MQTT routing identities may be assigned once, but must not drift afterward.
-- Display slugs, codes, and names remain independently editable.

CREATE OR REPLACE FUNCTION "protect_mqtt_key_change"() RETURNS TRIGGER AS $$
BEGIN
  IF OLD."mqtt_key" IS NOT NULL AND NEW."mqtt_key" IS DISTINCT FROM OLD."mqtt_key" THEN
    RAISE EXCEPTION 'registered mqtt key is immutable'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "organizations_protect_mqtt_key_change"
  BEFORE UPDATE OF "mqtt_key" ON "organizations"
  FOR EACH ROW EXECUTE FUNCTION "protect_mqtt_key_change"();

CREATE TRIGGER "sites_protect_mqtt_key_change"
  BEFORE UPDATE OF "mqtt_key" ON "sites"
  FOR EACH ROW EXECUTE FUNCTION "protect_mqtt_key_change"();

CREATE TRIGGER "assets_protect_mqtt_key_change"
  BEFORE UPDATE OF "mqtt_key" ON "assets"
  FOR EACH ROW EXECUTE FUNCTION "protect_mqtt_key_change"();

CREATE TRIGGER "sensors_protect_mqtt_key_change"
  BEFORE UPDATE OF "mqtt_key" ON "sensors"
  FOR EACH ROW EXECUTE FUNCTION "protect_mqtt_key_change"();

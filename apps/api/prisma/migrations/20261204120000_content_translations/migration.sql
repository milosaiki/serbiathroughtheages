-- Per-record translations of the content text fields: {"sr": {...}} (Serbian, Cyrillic).
-- English stays in the existing columns; Serbian Latin is transliterated at read time.
-- Shape: packages/contracts/src/i18n.ts, validated on write by the shared zod schemas.
--
-- Forward-only, like every migration here. To undo it, drop the seven columns in a new migration.

ALTER TABLE "eras"      ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "eras_translations_chk"      CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "people"    ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "people_translations_chk"    CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "battles"   ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "battles_translations_chk"   CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "reigns"    ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "reigns_translations_chk"    CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "dynasties" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "dynasties_translations_chk" CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "cities"    ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "cities_translations_chk"    CHECK (jsonb_typeof("translations") = 'object');
ALTER TABLE "places"    ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}', ADD CONSTRAINT "places_translations_chk"    CHECK (jsonb_typeof("translations") = 'object');

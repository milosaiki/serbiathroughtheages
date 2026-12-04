-- Media roles: what an image shows, by the Wikidata statement it came from.
-- Values mirror MEDIA_ROLES in packages/contracts/src/sync.ts. Existing rows (P18 or the page image) become 'image'.
ALTER TABLE "media" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'image';
ALTER TABLE "media" ADD CONSTRAINT "media_role_chk" CHECK ("role" IN ('image', 'coat-of-arms', 'flag'));

-- One row per (entity, role, file): the same file may be both an entity's image (P18) and its coat of arms (P94).
DROP INDEX "media_entity_file_key";
CREATE UNIQUE INDEX "media_entity_role_file_key" ON "media"("entity_type", "entity_id", "role", "file");

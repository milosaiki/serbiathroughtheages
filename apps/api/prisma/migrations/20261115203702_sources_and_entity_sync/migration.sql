-- Sources and per-record sync (docs/superpowers/specs/2026-11-15-sources-and-entity-sync-design.md):
-- admin-managed global sources, extra source URLs per record, per-record (scoped) runs, and the
-- "item" suggestion kind. Values mirror SOURCE_READ_STATUSES / SYNC_ENTITY_TYPES / SUGGESTION_KINDS
-- in packages/contracts/src/sync.ts.

-- AlterTable
ALTER TABLE "sync_runs" ADD COLUMN     "scope_entity_id" TEXT,
ADD COLUMN     "scope_entity_type" TEXT;

-- CreateTable
CREATE TABLE "sync_sources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "url" TEXT NOT NULL,
    "label" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_read_at" TIMESTAMPTZ(3),
    "last_status" TEXT,
    "last_error" TEXT,

    CONSTRAINT "sync_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entity_sources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "label" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_read_at" TIMESTAMPTZ(3),
    "last_status" TEXT,
    "last_error" TEXT,

    CONSTRAINT "entity_sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sync_sources_url_key" ON "sync_sources"("url");

-- CreateIndex
CREATE INDEX "entity_sources_entity_idx" ON "entity_sources"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "entity_sources_entity_url_key" ON "entity_sources"("entity_type", "entity_id", "url");

-- CreateIndex
CREATE INDEX "sync_runs_scope_idx" ON "sync_runs"("scope_entity_type", "scope_entity_id", "started_at" DESC);

-- ---- Hand-written: CHECK constraints Prisma cannot express, and the seed source ----------------

-- A run is either full (no scope) or covers exactly one record.
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_scope_chk"
  CHECK (("scope_entity_type" IS NULL) = ("scope_entity_id" IS NULL));
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_scope_type_chk"
  CHECK ("scope_entity_type" IN ('eras', 'people', 'battles', 'dynasties', 'cities', 'places'));

ALTER TABLE "sync_sources" ADD CONSTRAINT "sync_sources_url_chk"
  CHECK (char_length("url") <= 2048 AND "url" LIKE 'https://%');
ALTER TABLE "sync_sources" ADD CONSTRAINT "sync_sources_label_chk" CHECK (char_length("label") BETWEEN 1 AND 120);
ALTER TABLE "sync_sources" ADD CONSTRAINT "sync_sources_sort_chk" CHECK ("sort" BETWEEN 0 AND 32767);
ALTER TABLE "sync_sources" ADD CONSTRAINT "sync_sources_last_status_chk" CHECK ("last_status" IN ('ok', 'error'));
ALTER TABLE "sync_sources" ADD CONSTRAINT "sync_sources_last_error_chk" CHECK (char_length("last_error") <= 500);

ALTER TABLE "entity_sources" ADD CONSTRAINT "entity_sources_entity_type_chk"
  CHECK ("entity_type" IN ('eras', 'people', 'battles', 'dynasties', 'cities', 'places'));
ALTER TABLE "entity_sources" ADD CONSTRAINT "entity_sources_url_chk"
  CHECK (char_length("url") <= 2048 AND "url" LIKE 'https://%');
ALTER TABLE "entity_sources" ADD CONSTRAINT "entity_sources_label_chk" CHECK (char_length("label") BETWEEN 1 AND 120);
ALTER TABLE "entity_sources" ADD CONSTRAINT "entity_sources_last_status_chk" CHECK ("last_status" IN ('ok', 'error'));
ALTER TABLE "entity_sources" ADD CONSTRAINT "entity_sources_last_error_chk" CHECK (char_length("last_error") <= 500);

-- "item" appends one fact or relation to a person.
ALTER TABLE "suggestions" DROP CONSTRAINT "suggestions_kind_chk";
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_kind_chk"
  CHECK ("kind" IN ('link', 'field', 'event', 'item', 'create'));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_item_type_chk" CHECK ("kind" <> 'item' OR "entity_type" = 'people');

-- Replaces the WIKI_SOURCE_PAGE default: the article full runs read until now.
INSERT INTO "sync_sources" ("url", "label", "sort") VALUES ('https://en.wikipedia.org/wiki/History_of_Serbia', 'History of Serbia', 0);

-- CreateTable
CREATE TABLE "sync_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trigger" TEXT NOT NULL,
    "triggered_by" TEXT,
    "status" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "stats" JSONB NOT NULL DEFAULT '{}',
    "error" TEXT,
    "llm_enabled" BOOLEAN NOT NULL,

    CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suggestions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "run_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "origin" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "proposal" JSONB NOT NULL,
    "source_url" TEXT NOT NULL,
    "evidence" TEXT,
    "fingerprint" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "decided_by" TEXT,

    CONSTRAINT "suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wiki_links" (
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "wikipedia_title" TEXT NOT NULL,
    "wikidata_id" TEXT,
    "method" TEXT NOT NULL,
    "last_synced_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wiki_links_pkey" PRIMARY KEY ("entity_type","entity_id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "original_url" TEXT NOT NULL,
    "thumb_url" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "license" TEXT NOT NULL,
    "license_url" TEXT,
    "artist" TEXT,
    "credit" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "llm_extractions" (
    "key" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "output" JSONB NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "cache_read_tokens" INTEGER NOT NULL,
    "cost_usd" DECIMAL(10,6) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "llm_extractions_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "sync_runs_started_at_idx" ON "sync_runs"("started_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "sync_runs_one_running_key" ON "sync_runs"("status") WHERE (status = 'running');

-- CreateIndex
CREATE UNIQUE INDEX "suggestions_fingerprint_key" ON "suggestions"("fingerprint");

-- CreateIndex
CREATE INDEX "suggestions_pending_idx" ON "suggestions"("status", "created_at" DESC, "id") WHERE (status = 'pending');

-- CreateIndex
CREATE INDEX "suggestions_run_idx" ON "suggestions"("run_id");

-- CreateIndex
CREATE INDEX "suggestions_entity_idx" ON "suggestions"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "wiki_links_wikidata_idx" ON "wiki_links"("wikidata_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_entity_file_key" ON "media"("entity_type", "entity_id", "file");

-- AddForeignKey
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "sync_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---- Hand-written (before first apply): CHECK constraints Prisma cannot express ------------------
-- Enum values mirror SYNC_* / SUGGESTION_* / WIKI_LINK_METHODS in packages/contracts/src/sync.ts.

ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_trigger_chk" CHECK ("trigger" IN ('schedule', 'manual'));
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_status_chk"
  CHECK ("status" IN ('running', 'succeeded', 'partial', 'failed'));
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_finished_chk" CHECK (("status" = 'running') = ("finished_at" IS NULL));

ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_kind_chk" CHECK ("kind" IN ('link', 'field', 'event', 'create'));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_status_chk"
  CHECK ("status" IN ('pending', 'accepted', 'rejected', 'superseded'));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_origin_chk" CHECK ("origin" IN ('wikidata', 'llm'));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_entity_type_chk"
  CHECK ("entity_type" IN ('eras', 'people', 'battles', 'dynasties', 'cities', 'places'));
-- create suggestions target a resource but no entity yet; every other kind targets one entity.
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_entity_chk" CHECK (("kind" = 'create') = ("entity_id" IS NULL));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_create_type_chk"
  CHECK ("kind" <> 'create' OR "entity_type" IN ('people', 'battles', 'places'));
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_event_type_chk" CHECK ("kind" <> 'event' OR "entity_type" = 'eras');
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_evidence_len_chk" CHECK (char_length("evidence") <= 300);
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_decided_chk" CHECK (("status" = 'pending') = ("decided_at" IS NULL));

ALTER TABLE "wiki_links" ADD CONSTRAINT "wiki_links_entity_type_chk"
  CHECK ("entity_type" IN ('eras', 'people', 'battles', 'dynasties', 'cities', 'places'));
ALTER TABLE "wiki_links" ADD CONSTRAINT "wiki_links_method_chk" CHECK ("method" IN ('exact', 'accepted', 'admin'));
ALTER TABLE "wiki_links" ADD CONSTRAINT "wiki_links_wikidata_chk" CHECK ("wikidata_id" ~ '^Q[0-9]+$');
ALTER TABLE "wiki_links" ADD CONSTRAINT "wiki_links_title_chk" CHECK (char_length("wikipedia_title") BETWEEN 1 AND 255);

ALTER TABLE "media" ADD CONSTRAINT "media_entity_type_chk"
  CHECK ("entity_type" IN ('eras', 'people', 'battles', 'dynasties', 'cities', 'places'));
-- Images are only ever served from Wikimedia's upload host.
ALTER TABLE "media" ADD CONSTRAINT "media_original_url_chk" CHECK ("original_url" LIKE 'https://upload.wikimedia.org/%');
ALTER TABLE "media" ADD CONSTRAINT "media_thumb_url_chk" CHECK ("thumb_url" LIKE 'https://upload.wikimedia.org/%');
ALTER TABLE "media" ADD CONSTRAINT "media_size_chk" CHECK ("width" > 0 AND "height" > 0);

ALTER TABLE "llm_extractions" ADD CONSTRAINT "llm_extractions_key_chk" CHECK ("key" ~ '^[0-9a-f]{64}$');
ALTER TABLE "llm_extractions" ADD CONSTRAINT "llm_extractions_tokens_chk"
  CHECK ("input_tokens" >= 0 AND "output_tokens" >= 0 AND "cache_read_tokens" >= 0 AND "cost_usd" >= 0);

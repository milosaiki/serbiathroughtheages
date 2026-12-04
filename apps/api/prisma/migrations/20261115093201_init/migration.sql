-- CreateTable
CREATE TABLE "eras" (
    "id" TEXT NOT NULL,
    "sort" SMALLINT NOT NULL,
    "short" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "years_label" TEXT NOT NULL,
    "start_year" SMALLINT NOT NULL,
    "end_year" SMALLINT NOT NULL,
    "capital" TEXT,
    "people_label" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "border" JSONB,
    "kosovo" JSONB,
    "neighbors" JSONB NOT NULL DEFAULT '[]',
    "events" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "people" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_cyr" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reign_label" TEXT NOT NULL,
    "reign_ranges" JSONB NOT NULL DEFAULT '[]',
    "life" TEXT NOT NULL,
    "dynasty" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "facts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "relations" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "battles" (
    "id" TEXT NOT NULL,
    "era_id" TEXT NOT NULL,
    "year" SMALLINT NOT NULL,
    "date_label" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "lon" DOUBLE PRECISION,
    "lat" DOUBLE PRECISION,
    "participants" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "not_under_rule" BOOLEAN NOT NULL DEFAULT false,
    "tone" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "serbian_side" TEXT NOT NULL,
    "opponent" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "battles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sort" SMALLINT NOT NULL,
    "era_id" TEXT NOT NULL,
    "ruler_id" TEXT,
    "start_year" SMALLINT NOT NULL,
    "end_year" SMALLINT NOT NULL,
    "label" TEXT,
    "note" TEXT,
    "title" TEXT,
    "text" TEXT,
    "figures" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tone" TEXT NOT NULL DEFAULT 'medieval',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dynasties" (
    "id" TEXT NOT NULL,
    "sort" SMALLINT NOT NULL,
    "label" TEXT NOT NULL,
    "span" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "generations" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dynasties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "places" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "from_year" SMALLINT NOT NULL,
    "to_year" SMALLINT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "eras_sort_key" ON "eras"("sort");

-- CreateIndex
CREATE INDEX "eras_capital_idx" ON "eras"("capital");

-- CreateIndex
CREATE INDEX "battles_era_year_idx" ON "battles"("era_id", "year");

-- CreateIndex
CREATE UNIQUE INDEX "reigns_sort_key" ON "reigns"("sort");

-- CreateIndex
CREATE INDEX "reigns_era_idx" ON "reigns"("era_id");

-- CreateIndex
CREATE INDEX "reigns_ruler_idx" ON "reigns"("ruler_id");

-- CreateIndex
CREATE UNIQUE INDEX "dynasties_sort_key" ON "dynasties"("sort");

-- CreateIndex
CREATE INDEX "places_years_idx" ON "places"("from_year", "to_year");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- AddForeignKey
ALTER TABLE "eras" ADD CONSTRAINT "eras_capital_fkey" FOREIGN KEY ("capital") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battles" ADD CONSTRAINT "battles_era_id_fkey" FOREIGN KEY ("era_id") REFERENCES "eras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reigns" ADD CONSTRAINT "reigns_era_id_fkey" FOREIGN KEY ("era_id") REFERENCES "eras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reigns" ADD CONSTRAINT "reigns_ruler_id_fkey" FOREIGN KEY ("ruler_id") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Constraints Prisma's schema language cannot express. Hand-written; keep them in sync
-- with packages/contracts (enums) and the zod refinements (ordering, pairing).
-- ---------------------------------------------------------------------------

-- Scalar lists are NOT NULL in the original schema; Prisma always emits them nullable.
ALTER TABLE "people" ALTER COLUMN "facts" SET NOT NULL;
ALTER TABLE "battles" ALTER COLUMN "participants" SET NOT NULL;
ALTER TABLE "reigns" ALTER COLUMN "figures" SET NOT NULL;

ALTER TABLE "eras" ADD CONSTRAINT "eras_years_chk" CHECK ("end_year" >= "start_year");

ALTER TABLE "people" ADD CONSTRAINT "people_dynasty_chk"
  CHECK ("dynasty" IN ('nemanjic', 'lazarevic', 'brankovic', 'karadjordjevic', 'obrenovic', 'mrnjavcevic', 'other'));

ALTER TABLE "battles" ADD CONSTRAINT "battles_tone_chk" CHECK ("tone" IN ('win', 'loss', 'mixed'));
ALTER TABLE "battles" ADD CONSTRAINT "battles_coords_chk" CHECK (("lon" IS NULL) = ("lat" IS NULL));

ALTER TABLE "reigns" ADD CONSTRAINT "reigns_years_chk" CHECK ("end_year" >= "start_year");
ALTER TABLE "reigns" ADD CONSTRAINT "reigns_title_chk" CHECK ("ruler_id" IS NOT NULL OR "title" IS NOT NULL);
ALTER TABLE "reigns" ADD CONSTRAINT "reigns_tone_chk"
  CHECK ("tone" IN ('medieval', 'ottoman', 'principality', 'great-war', 'royal-yugoslav', 'socialist', 'republic'));

ALTER TABLE "places" ADD CONSTRAINT "places_kind_chk"
  CHECK ("kind" IN ('monastery', 'fortress', 'mine', 'site', 'city', 'memorial'));
ALTER TABLE "places" ADD CONSTRAINT "places_years_chk" CHECK ("to_year" >= "from_year");

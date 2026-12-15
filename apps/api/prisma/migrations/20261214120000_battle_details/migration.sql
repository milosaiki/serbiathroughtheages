-- Longer battle pages: background, course and aftermath sections plus a key-facts list.
-- The sections are nullable so records without them still validate; the page shows only what is filled.
ALTER TABLE "battles"
    ADD COLUMN "background" TEXT,
    ADD COLUMN "course" TEXT,
    ADD COLUMN "aftermath" TEXT,
    ADD COLUMN "facts" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

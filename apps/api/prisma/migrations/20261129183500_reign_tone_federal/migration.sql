-- Adds the 'federal' period tone: FR Yugoslavia and the State Union of Serbia and Montenegro,
-- 1992-2006. Values mirror PERIOD_TONES in packages/contracts/src/content.ts.
--
-- Forward-only, like every migration here. To undo it, first move the 'federal' reigns to
-- another tone, then restore the previous list in a new migration.

ALTER TABLE "reigns"
  DROP CONSTRAINT "reigns_tone_chk",
  ADD CONSTRAINT "reigns_tone_chk"
    CHECK ("tone" IN ('medieval', 'ottoman', 'principality', 'great-war', 'royal-yugoslav', 'socialist', 'federal', 'republic'));

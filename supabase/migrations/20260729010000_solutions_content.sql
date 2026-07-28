-- Solutions: the content fields the detail page renders.
--
-- The baseline dropped pain_points_* and features_* because nothing read them
-- and the seed set none. That was true of the *seeded* 73 solutions, but not of
-- the six hand-written ones in frontend/lib/data/solutions.ts, which the public
-- detail page has been rendering all along — it maps over both arrays
-- unconditionally. Folding those six into the database is what finally
-- collapses the two catalogues into one, so the columns have to come back.
--
-- TEXT[] rather than JSONB: these are flat lists of strings, and the array type
-- keeps the seed readable and the CHECK constraints simple.

ALTER TABLE solutions
  ADD COLUMN IF NOT EXISTS pain_points_en TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pain_points_hy TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pain_points_ru TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS features_en    TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS features_hy    TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS features_ru    TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN solutions.pain_points_en IS
  'Problems this solution addresses. Rendered as a list on the detail page; empty array is valid.';
COMMENT ON COLUMN solutions.features_en IS
  'Shipped capabilities. The detail page shows the count, so an empty array renders as "0 Features".';

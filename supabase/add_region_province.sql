-- =============================================================================
-- Electys — Map Provinces to Electoral Regions (public.region.province)
-- =============================================================================
-- Safe & idempotent: run in Supabase Dashboard -> SQL Editor.
--   • Adds public.region.province (varchar(80)) + index.
--   • Backfills all existing & seeded regions to their exact province.
--   • Reloads PostgREST schema cache so the Next.js app sees region.province
--     immediately.
-- =============================================================================

BEGIN;

ALTER TABLE public.region
  ADD COLUMN IF NOT EXISTS province varchar(80);

CREATE INDEX IF NOT EXISTS idx_region_province
  ON public.region (province);

-- Backfill all existing & seeded regions cleanly
UPDATE public.region
SET province = CASE
  WHEN region_name IN ('Pakistan', 'NA-47 Islamabad-II')
    OR location ILIKE '%islamabad%'
    THEN 'Islamabad Capital Territory'
  WHEN region_name IN ('Na 120', 'NA-130', 'NA-129', 'NA-128 Lahore-XII', 'PP-161 Lahore-XVII')
    OR location ILIKE '%punjab%'
    OR location ILIKE '%lahore%'
    THEN 'Punjab'
  WHEN region_name IN ('NA-242 Karachi Keamari-I')
    OR location ILIKE '%sindh%'
    OR location ILIKE '%karachi%'
    THEN 'Sindh'
  WHEN region_name IN ('NA-31 Peshawar-IV')
    OR location ILIKE '%khyber%'
    OR location ILIKE '%peshawar%'
    THEN 'Khyber Pakhtunkhwa'
  WHEN region_name IN ('NA-263 Quetta-II')
    OR location ILIKE '%balochistan%'
    OR location ILIKE '%quetta%'
    THEN 'Balochistan'
  WHEN location ILIKE '%gilgit%'
    THEN 'Gilgit-Baltistan'
  WHEN location ILIKE '%kashmir%' OR location ILIKE '%muzaffarabad%'
    THEN 'Azad Jammu & Kashmir'
  ELSE province
END
WHERE province IS NULL;

COMMIT;

-- Reload PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';

-- Verify every region now has a mapped province
SELECT
  region_id,
  region_name,
  province,
  location,
  type
FROM public.region
ORDER BY province NULLS LAST, region_name;

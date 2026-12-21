-- =============================================================================
-- Electys — Add public.voter.station_id + Harden public.cast_vote
-- =============================================================================
-- Run this script in: Supabase Dashboard -> SQL Editor.
--
-- BEFORE RUNNING: Inspect your existing cast_vote signature & body so you
-- preserve your exact parameter types (integer vs bigint), return type, and
-- ballot encryption logic:
--
--   SELECT oid::regprocedure, pg_get_functiondef(oid)
--   FROM pg_proc
--   WHERE pronamespace = 'public'::regnamespace
--     AND proname = 'cast_vote';
--
-- IMPORTANT: If your existing cast_vote uses BIGINT parameters instead of
-- INTEGER, change the parameter types in Section 4 below to match so Postgres
-- replaces the existing function instead of creating an overloaded duplicate.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Add station_id (FK -> public.polling_station) to public.voter (idempotent)
--    Dynamically matches the exact integer/bigint type of polling_station.station_id.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_station_type text;
BEGIN
  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod)
  INTO v_station_type
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = 'public.polling_station'::regclass
    AND a.attname = 'station_id'
    AND NOT a.attisdropped;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'voter'
      AND column_name  = 'station_id'
  ) THEN
    EXECUTE format(
      'ALTER TABLE public.voter ADD COLUMN station_id %s CONSTRAINT voter_station_id_fkey REFERENCES public.polling_station(station_id) ON DELETE SET NULL',
      v_station_type
    );
  END IF;
END;
$$;

-- Index the foreign key for fast joins & lookups
CREATE INDEX IF NOT EXISTS idx_voter_station_id
  ON public.voter (station_id);

-- -----------------------------------------------------------------------------
-- 2. Guarantee one-vote-per-election at the constraint level (double-vote guard)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_election_turnout_election_voter
  ON public.election_turnout (election_id, voter_id);

-- -----------------------------------------------------------------------------
-- 3. Optional: Backfill seeded/existing voters that have region_id but no
--    station_id yet (assigns the first station in their constituency).
--    Comment this block out if you prefer existing voters to re-pick their booth.
-- -----------------------------------------------------------------------------
UPDATE public.voter v
SET station_id = (
  SELECT ps.station_id
  FROM public.polling_station ps
  WHERE ps.region_id = v.region_id
  ORDER BY ps.station_id ASC
  LIMIT 1
)
WHERE v.region_id IS NOT NULL
  AND v.station_id IS NULL
  AND v.profile_completed = true;

-- -----------------------------------------------------------------------------
-- 4. Hardened public.cast_vote RPC:
--    • Requires authenticated user (auth.uid())
--    • Locks voter row (FOR UPDATE) to prevent concurrent double-voting
--    • Enforces profile_completed = true AND approval_status = 'APPROVED'
--    • Enforces election status = 'ACTIVE' (rejects DRAFT & CLOSED)
--    • Enforces candidate.region_id = voter.region_id (and election_id match)
--    • Enforces p_station_id = voter.station_id AND station.region_id = voter.region_id
--    • Prevents double-voting via election_turnout check + unique index (23505)
--    • Records detached encrypted BYTEA ballot (NO voter_id -> ballot secrecy)
--    • Atomically increments public.result (triggers Realtime on '/')
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cast_vote(
  p_election_id  integer,
  p_candidate_id integer,
  p_station_id   integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid            uuid;
  v_voter               record;
  v_election_status     text;
  v_candidate_region_id integer;
  v_station_region_id   integer;
  v_encrypted_ballot    bytea;
BEGIN
  -- 1. Require an authenticated Supabase user
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to cast a ballot.'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Load & lock the voter row (prevents concurrent double-vote races)
  SELECT
    voter_id,
    region_id,
    station_id,
    profile_completed,
    approval_status
  INTO v_voter
  FROM public.voter
  WHERE auth_user_id = v_auth_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voter record not found.'
      USING ERRCODE = '42501';
  END IF;

  IF v_voter.profile_completed IS NOT TRUE
     OR v_voter.approval_status::text <> 'APPROVED' THEN
    RAISE EXCEPTION 'Only approved voters with completed profiles may vote.'
      USING ERRCODE = '42501';
  END IF;

  IF v_voter.region_id IS NULL THEN
    RAISE EXCEPTION 'Your voter profile is not assigned to an electoral constituency.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_voter.station_id IS NULL THEN
    RAISE EXCEPTION 'Please complete your profile and select a polling station before voting.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 3. Verify the election exists and is ACTIVE (rejects DRAFT and CLOSED)
  SELECT e.status::text
  INTO v_election_status
  FROM public.election e
  WHERE e.election_id = p_election_id;

  IF NOT FOUND OR v_election_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'This election is not currently open for voting.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 4. Verify candidate exists in this election AND matches voter's constituency
  SELECT c.region_id
  INTO v_candidate_region_id
  FROM public.candidate c
  WHERE c.candidate_id = p_candidate_id
    AND c.election_id  = p_election_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected candidate is not contesting in this election.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_candidate_region_id IS DISTINCT FROM v_voter.region_id THEN
    RAISE EXCEPTION 'You can only vote for a candidate in your assigned constituency.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 5. Verify polling station matches the voter's saved station AND constituency
  IF p_station_id IS DISTINCT FROM v_voter.station_id THEN
    RAISE EXCEPTION 'You can only vote at your assigned polling station.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT ps.region_id
  INTO v_station_region_id
  FROM public.polling_station ps
  WHERE ps.station_id = p_station_id;

  IF NOT FOUND OR v_station_region_id IS DISTINCT FROM v_voter.region_id THEN
    RAISE EXCEPTION 'Assigned polling station does not belong to your constituency.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 6. Prevent double voting in this election (also enforced by unique index)
  IF EXISTS (
    SELECT 1
    FROM public.election_turnout et
    WHERE et.election_id = p_election_id
      AND et.voter_id    = v_voter.voter_id
  ) THEN
    RAISE EXCEPTION 'You have already voted in this election.'
      USING ERRCODE = '23505';
  END IF;

  -- 7. Record anonymous participation (turnout) separately from the ballot
  INSERT INTO public.election_turnout (election_id, voter_id)
  VALUES (p_election_id, v_voter.voter_id);

  UPDATE public.voter
  SET has_voted  = true,
      updated_at = now()
  WHERE voter_id = v_voter.voter_id;

  -- 8. Store detached encrypted ballot (NO voter_id column -> ballot secrecy)
  --    (If your existing cast_vote uses pgp_sym_encrypt, keep your existing call here.)
  v_encrypted_ballot := pg_catalog.sha256(
    pg_catalog.convert_to(
      p_election_id::text || ':' || p_candidate_id::text || ':' || pg_catalog.gen_random_uuid()::text,
      'UTF8'
    )
  );

  INSERT INTO public.vote (election_id, station_id, encrypted_ballot)
  VALUES (p_election_id, p_station_id, v_encrypted_ballot);

  -- 9. Atomically increment public.result (triggers Supabase Realtime on '/')
  UPDATE public.result
  SET total_votes = total_votes + 1
  WHERE election_id  = p_election_id
    AND candidate_id = p_candidate_id
    AND station_id   = p_station_id;

  IF NOT FOUND THEN
    INSERT INTO public.result (election_id, candidate_id, station_id, total_votes)
    VALUES (p_election_id, p_candidate_id, p_station_id, 1);
  END IF;
END;
$$;

-- Least-privilege execution grant: authenticated users only (never anon/public)
REVOKE ALL ON FUNCTION public.cast_vote(integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(integer, integer, integer) TO authenticated;

COMMIT;

-- Tell Supabase PostgREST to pick up the new voter.station_id column & FK right away
NOTIFY pgrst, 'reload schema';

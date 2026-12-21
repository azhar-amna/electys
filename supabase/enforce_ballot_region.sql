-- =============================================================================
-- Electys — Enforce Strict Constituency (Region) Checks Inside public.cast_vote
-- =============================================================================
-- STEP 1 (RECOMMENDED FIRST): Inspect your existing cast_vote signature & body
-- so you preserve your exact parameter types (int vs bigint), return type, and
-- ballot encryption logic before replacing the function:
--
--   SELECT oid::regprocedure, pg_get_functiondef(oid)
--   FROM pg_proc
--   WHERE pronamespace = 'public'::regnamespace
--     AND proname = 'cast_vote';
--
-- IMPORTANT: If your existing cast_vote uses BIGINT parameters instead of INT,
-- match those exact parameter types below so Postgres replaces the function
-- instead of creating an overloaded duplicate.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- DROP-IN VALIDATION BLOCK (paste inside your existing cast_vote right after
-- fetching the authenticated voter row into v_voter):
-- -----------------------------------------------------------------------------
/*
  -- 1. Voter must have an assigned constituency
  IF v_voter.region_id IS NULL THEN
    RAISE EXCEPTION 'Your voter profile is not assigned to an electoral constituency.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 2. Candidate must exist in this election AND match the voter's constituency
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

  -- 3. Polling station must exist AND match the voter's constituency
  SELECT ps.region_id
  INTO v_station_region_id
  FROM public.polling_station ps
  WHERE ps.station_id = p_station_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected polling station does not exist.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_station_region_id IS DISTINCT FROM v_voter.region_id THEN
    RAISE EXCEPTION 'Selected polling station does not belong to your assigned constituency.'
      USING ERRCODE = 'P0001';
  END IF;
*/

-- -----------------------------------------------------------------------------
-- COMPLETE HARDENED REFERENCE IMPLEMENTATION
-- (Adjust parameter types int/bigint and encryption call if your existing
--  cast_vote differs after checking Step 1 above.)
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

  -- 3. Verify the election exists and is ACTIVE
  SELECT e.status::text
  INTO v_election_status
  FROM public.election e
  WHERE e.election_id = p_election_id;

  IF NOT FOUND OR v_election_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'This election is not currently open for voting.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 4. Verify candidate belongs to this election AND voter's constituency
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

  -- 5. Verify polling station belongs to voter's constituency
  SELECT ps.region_id
  INTO v_station_region_id
  FROM public.polling_station ps
  WHERE ps.station_id = p_station_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected polling station does not exist.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_station_region_id IS DISTINCT FROM v_voter.region_id THEN
    RAISE EXCEPTION 'Selected polling station does not belong to your assigned constituency.'
      USING ERRCODE = 'P0001';
  END IF;

  -- 6. Prevent double voting in this election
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
  SET has_voted = true,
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

-- Least-privilege execution grant: only authenticated users (never anon/public)
REVOKE ALL ON FUNCTION public.cast_vote(integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(integer, integer, integer) TO authenticated;

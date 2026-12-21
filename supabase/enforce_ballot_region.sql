-- =============================================================================
-- Electys — Add public.voter.station_id + Harden Live public.cast_vote
-- =============================================================================
-- Tailored directly to your live cast_vote(integer, integer, integer) function:
--   • Preserves your exact pgp_sym_encrypt JSON ballot encryption & ON CONFLICT
--     tally upsert.
--   • Adds public.voter.station_id (FK -> public.polling_station) + index.
--   • Guarantees unique (election_id, voter_id) on public.election_turnout.
--   • Adds strict region_id & saved station_id assertions inside cast_vote.
--   • Reloads the PostgREST schema cache so the Next.js app sees station_id
--     immediately.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Add station_id (FK -> public.polling_station) to public.voter (idempotent)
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

CREATE INDEX IF NOT EXISTS idx_voter_station_id
  ON public.voter (station_id);

-- -----------------------------------------------------------------------------
-- 2. Guarantee one-vote-per-election at the DB constraint level (idempotent)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_election_turnout_election_voter
  ON public.election_turnout (election_id, voter_id);

-- -----------------------------------------------------------------------------
-- 3. Optional: Backfill existing completed voters that have region_id but no
--    station_id yet (assigns the first polling station in their region).
--    Comment out this UPDATE if you want existing voters to pick manually.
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
  AND v.profile_completed = TRUE;

-- -----------------------------------------------------------------------------
-- 4. Update public.cast_vote (preserving your exact pgp_sym_encrypt & upsert,
--    now enforcing voter.region_id, voter.station_id, candidate.region_id, and
--    polling_station.region_id)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cast_vote(
  p_election_id  integer,
  p_candidate_id integer,
  p_station_id   integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_uid                 UUID := auth.uid();
    v_voter_id            INTEGER;
    v_voter_region_id     INTEGER;
    v_voter_station_id    INTEGER;
    v_status              VARCHAR(20);
    v_completed           BOOLEAN;
    v_elec_stat           VARCHAR(30);
    v_candidate_region_id INTEGER;
    v_station_region_id   INTEGER;
    v_ballot_key          TEXT := 'STRONG_BALLOT_ENCRYPTION_KEY';
    v_payload             TEXT;
    v_cipher              BYTEA;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required to cast a vote.';
    END IF;

    -- Lock voter row to prevent concurrent double-voting
    SELECT voter_id, region_id, station_id, approval_status, profile_completed
    INTO v_voter_id, v_voter_region_id, v_voter_station_id, v_status, v_completed
    FROM public.voter
    WHERE auth_user_id = v_uid
    FOR UPDATE;

    IF v_voter_id IS NULL THEN
        RAISE EXCEPTION 'Voter record not found.';
    END IF;

    IF NOT v_completed THEN
        RAISE EXCEPTION 'Please complete your voter profile before voting.';
    END IF;

    IF v_status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Your voter account is currently % and not approved to vote.', v_status;
    END IF;

    IF v_voter_region_id IS NULL THEN
        RAISE EXCEPTION 'Your voter profile is not assigned to an electoral constituency.';
    END IF;

    IF v_voter_station_id IS NULL THEN
        RAISE EXCEPTION 'Please complete your voter profile and select a polling station before voting.';
    END IF;

    -- Reject votes when election is not ACTIVE (blocks DRAFT and CLOSED)
    SELECT status INTO v_elec_stat
    FROM public.election
    WHERE election_id = p_election_id;

    IF v_elec_stat IS NULL OR v_elec_stat <> 'ACTIVE' THEN
        RAISE EXCEPTION 'This election is not currently ACTIVE.';
    END IF;

    -- Assert candidate belongs to this election AND the voter's constituency
    SELECT region_id
    INTO v_candidate_region_id
    FROM public.candidate
    WHERE candidate_id = p_candidate_id
      AND election_id = p_election_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected candidate does not belong to this election.';
    END IF;

    IF v_candidate_region_id IS DISTINCT FROM v_voter_region_id THEN
        RAISE EXCEPTION 'You can only vote for a candidate in your assigned constituency.';
    END IF;

    -- Assert polling station matches voter's saved station AND constituency
    IF p_station_id IS DISTINCT FROM v_voter_station_id THEN
        RAISE EXCEPTION 'You can only vote at your assigned polling station.';
    END IF;

    SELECT region_id
    INTO v_station_region_id
    FROM public.polling_station
    WHERE station_id = p_station_id;

    IF NOT FOUND OR v_station_region_id IS DISTINCT FROM v_voter_region_id THEN
        RAISE EXCEPTION 'Assigned polling station does not belong to your constituency.';
    END IF;

    -- 1. Enforce one vote per voter per election via turnout record
    IF EXISTS (
        SELECT 1
        FROM public.election_turnout
        WHERE election_id = p_election_id
          AND voter_id = v_voter_id
    ) THEN
        RAISE EXCEPTION 'You have already voted in this election.'
            USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.election_turnout (election_id, voter_id)
    VALUES (p_election_id, v_voter_id);

    -- 2. Encrypt ballot payload (no voter_id stored on ballot)
    v_payload := json_build_object(
        'election_id', p_election_id,
        'candidate_id', p_candidate_id,
        'station_id', p_station_id,
        'nonce', gen_random_uuid()
    )::TEXT;

    v_cipher := pgp_sym_encrypt(v_payload, v_ballot_key);

    INSERT INTO public.vote (election_id, station_id, encrypted_ballot)
    VALUES (p_election_id, p_station_id, v_cipher);

    -- 3. Mark voter as having voted and increment live result tally
    UPDATE public.voter
    SET has_voted = TRUE,
        updated_at = NOW()
    WHERE voter_id = v_voter_id;

    INSERT INTO public.result (election_id, candidate_id, station_id, total_votes)
    VALUES (p_election_id, p_candidate_id, p_station_id, 1)
    ON CONFLICT (election_id, candidate_id, station_id)
    DO UPDATE SET total_votes = public.result.total_votes + 1;
END;
$function$;

-- Least-privilege grant: authenticated users only (never anon/public)
REVOKE ALL ON FUNCTION public.cast_vote(integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(integer, integer, integer) TO authenticated;

COMMIT;

-- Reload PostgREST schema cache so voter.station_id is available immediately
NOTIFY pgrst, 'reload schema';

"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { parsePositiveInt, sanitizePublicError } from "@/lib/validation";
import type {
  CandidateWithRelations,
  Election,
  VoterWithRegion,
} from "@/types/database";

interface BallotClientProps {
  voter: VoterWithRegion;
  activeElections: Election[];
  initialVotedElectionIds: number[];
  initialSelectedElectionId: number | null;
  candidates: CandidateWithRelations[];
}

export default function BallotClient({
  voter,
  activeElections,
  initialVotedElectionIds,
  initialSelectedElectionId,
  candidates,
}: BallotClientProps) {
  const router = useRouter();

  const [votedElectionIds, setVotedElectionIds] = useState<number[]>(
    initialVotedElectionIds
  );

  // Pick requested active election, or first unvoted active election, or first active election
  const [selectedElectionId, setSelectedElectionId] = useState<number>(() => {
    if (
      initialSelectedElectionId !== null &&
      activeElections.some((e) => e.election_id === initialSelectedElectionId)
    ) {
      return initialSelectedElectionId;
    }
    const firstUnvoted = activeElections.find(
      (e) => !initialVotedElectionIds.includes(e.election_id)
    );
    return firstUnvoted
      ? firstUnvoted.election_id
      : activeElections[0].election_id;
  });

  // Voter's saved polling station from their profile (must belong to their constituency)
  const savedStation = useMemo(() => {
    const station = voter.polling_station ?? null;
    if (
      !station ||
      voter.region_id === null ||
      voter.station_id === null ||
      station.station_id !== voter.station_id ||
      station.region_id !== voter.region_id
    ) {
      return null;
    }
    return station;
  }, [voter.polling_station, voter.region_id, voter.station_id]);

  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(
    null
  );

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [isCasting, setIsCasting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && confirmModalOpen && !isCasting) {
        setConfirmModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmModalOpen, isCasting]);

  const selectedElection = useMemo(
    () =>
      activeElections.find((e) => e.election_id === selectedElectionId) ??
      activeElections[0],
    [activeElections, selectedElectionId]
  );

  const hasVotedInSelectedElection = votedElectionIds.includes(
    selectedElection.election_id
  );

  const nextUnvotedElection = useMemo(
    () =>
      activeElections.find(
        (e) =>
          e.election_id !== selectedElection.election_id &&
          !votedElectionIds.includes(e.election_id)
      ) ?? null,
    [activeElections, selectedElection.election_id, votedElectionIds]
  );

  // Strictly scope candidates to the selected election AND the voter's own region
  const displayedCandidates = useMemo(() => {
    if (voter.region_id === null) return [];
    return candidates
      .filter(
        (c) =>
          c.election_id === selectedElection.election_id &&
          c.region_id === voter.region_id
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [candidates, selectedElection.election_id, voter.region_id]);

  const selectedCandidate = useMemo(
    () =>
      displayedCandidates.find((c) => c.candidate_id === selectedCandidateId) ??
      null,
    [displayedCandidates, selectedCandidateId]
  );

  const hasNoSavedStation = savedStation === null;
  const hasNoCandidates = displayedCandidates.length === 0;

  function handleSelectElection(electionId: number) {
    setSelectedElectionId(electionId);
    setSelectedCandidateId(null);
    setConfirmModalOpen(false);
    setErrorMessage(null);
  }

  function markElectionVoted(electionId: number) {
    setVotedElectionIds((prev) =>
      prev.includes(electionId) ? prev : [...prev, electionId]
    );
  }

  async function handleConfirmCastVote() {
    if (!selectedCandidate || !savedStation) {
      setErrorMessage(
        !savedStation
          ? "Complete your voter profile to select a polling station before voting."
          : "Select a candidate."
      );
      return;
    }

    if (
      voter.region_id === null ||
      selectedCandidate.region_id !== voter.region_id ||
      savedStation.region_id !== voter.region_id
    ) {
      setErrorMessage(
        "You can only vote for a candidate and polling station in your assigned constituency."
      );
      setConfirmModalOpen(false);
      return;
    }

    const electionId = parsePositiveInt(selectedElection.election_id);
    const candidateId = parsePositiveInt(selectedCandidate.candidate_id);
    const stationId = parsePositiveInt(savedStation.station_id);

    if (electionId === null || candidateId === null || stationId === null) {
      setErrorMessage("Invalid ballot selection.");
      setConfirmModalOpen(false);
      return;
    }

    setErrorMessage(null);
    setIsCasting(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("cast_vote", {
        p_election_id: electionId,
        p_candidate_id: candidateId,
        p_station_id: stationId,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (
          error.code === "23505" ||
          lower.includes("already voted") ||
          lower.includes("already cast")
        ) {
          setSelectedCandidateId(null);
          setConfirmModalOpen(false);
          markElectionVoted(electionId);
          router.refresh();
          return;
        }
        if (
          lower.includes("region") ||
          lower.includes("constituency") ||
          lower.includes("polling station")
        ) {
          setErrorMessage(
            "You can only vote for a candidate at your assigned polling station in your constituency."
          );
          setConfirmModalOpen(false);
          return;
        }
        setErrorMessage(
          sanitizePublicError(error, "Unable to submit ballot. Please try again.")
        );
        setConfirmModalOpen(false);
        return;
      }

      setSelectedCandidateId(null);
      setConfirmModalOpen(false);
      markElectionVoted(electionId);
      router.refresh();
    } catch {
      setErrorMessage("Unable to submit ballot.");
      setConfirmModalOpen(false);
    } finally {
      setIsCasting(false);
    }
  }

  const canOpenConfirm =
    !hasVotedInSelectedElection &&
    !hasNoSavedStation &&
    !hasNoCandidates &&
    Boolean(selectedCandidate) &&
    !isCasting;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6">
      {/* Multi-Election Switcher (shown whenever multiple elections are ACTIVE) */}
      {activeElections.length > 1 && (
        <div
          role="tablist"
          aria-label="Active Elections"
          className="flex flex-wrap gap-2 border-b border-[#1F2E26] pb-3"
        >
          {activeElections.map((election) => {
            const isCurrent =
              election.election_id === selectedElection.election_id;
            const isVoted = votedElectionIds.includes(election.election_id);

            return (
              <button
                key={election.election_id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                onClick={() => handleSelectElection(election.election_id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                  isCurrent
                    ? "border-[#10B981]/50 bg-[#052E16] text-[#22C55E]"
                    : "border-[#1F2E26] bg-[#111814] text-[#9CA3AF] hover:border-[#10B981]/30 hover:text-[#F3F4F6]"
                }`}
              >
                <span>{election.title}</span>
                {isVoted ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#090D0B] px-2 py-0.5 font-mono text-[10px] text-[#22C55E] uppercase">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Voted
                  </span>
                ) : (
                  <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 font-mono text-[10px] text-[#10B981] uppercase">
                    Open
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Permanent anonymous confirmation card for THIS election only */}
      {hasVotedInSelectedElection ? (
        <div className="mx-auto flex w-full max-w-lg flex-col py-6">
          <section className="ems-card border-[#10B981]/50 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#10B981]/50 bg-[#052E16] text-[#22C55E]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-semibold text-[#F3F4F6]">
              Encrypted Ballot Recorded
            </h1>
            <p className="mt-2 text-xs text-[#9CA3AF]">
              {selectedElection.title} &bull; {voter.cnic}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[#9CA3AF]">
              Your encrypted ballot for this election is permanently recorded
              and cannot be viewed or changed.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {nextUnvotedElection && (
                <button
                  type="button"
                  onClick={() =>
                    handleSelectElection(nextUnvotedElection.election_id)
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#090D0B] hover:bg-[#22C55E]"
                >
                  <span>Vote in {nextUnvotedElection.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <Link
                href="/"
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  nextUnvotedElection
                    ? "border border-[#1F2E26] bg-[#090D0B] font-medium text-[#F3F4F6] hover:border-[#10B981]/50"
                    : "bg-[#10B981] text-[#090D0B] hover:bg-[#22C55E]"
                }`}
              >
                Live Results
              </Link>
              <Link
                href="/dashboard"
                className="rounded-lg border border-[#1F2E26] bg-[#090D0B] px-4 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#10B981]/50"
              >
                Dashboard
              </Link>
            </div>
          </section>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
                {selectedElection.title}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-[var(--muted)]">
                {voter.cnic}
                {voter.region ? ` • ${voter.region.region_name}` : ""}
              </p>
            </div>

            {savedStation && (
              <div
                aria-label="Assigned polling station"
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs"
              >
                <MapPin
                  className="h-4 w-4 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--foreground)]">
                    {savedStation.name}
                  </p>
                  {savedStation.location && (
                    <p className="truncate text-[11px] text-[var(--muted)]">
                      {savedStation.location}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {hasNoSavedStation && (
            <div
              role="alert"
              className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--warning)]/45 bg-[var(--surface-elevated)] px-4 py-3 text-xs text-[var(--warning)] sm:flex-row sm:items-center"
            >
              <span className="inline-flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  No polling station is saved on your profile. Please complete
                  your profile on the dashboard to select your local polling
                  station before voting.
                </span>
              </span>
              <Link
                href="/dashboard"
                className="shrink-0 rounded-md bg-[var(--primary)] px-3 py-1.5 text-center font-semibold text-white hover:bg-[var(--primary-hover)]"
              >
                Complete Profile
              </Link>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between rounded-lg border border-[#EF4444]/40 bg-[#2A0D10] px-4 py-2.5 text-xs text-[#EF4444]"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="cursor-pointer hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Candidate Selection */}
          <section className="ems-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Select Candidate
              </h2>
              {voter.region && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--primary)]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  <span>{voter.region.region_name}</span>
                </span>
              )}
            </div>

            {hasNoCandidates ? (
              <p className="py-10 text-center text-xs text-[var(--muted)]">
                No candidates are contesting in your constituency for this
                election
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label="Candidates"
                className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {displayedCandidates.map((candidate) => {
                  const isSelected =
                    selectedCandidateId === candidate.candidate_id;

                  return (
                    <button
                      key={candidate.candidate_id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={hasNoSavedStation}
                      onClick={() => {
                        setErrorMessage(null);
                        setSelectedCandidateId(candidate.candidate_id);
                      }}
                      className={`flex cursor-pointer items-center gap-3.5 rounded-lg border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        isSelected
                          ? "border-[var(--primary)] bg-[var(--primary)]/10"
                          : "border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/50"
                      }`}
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1">
                        {candidate.election_symbol?.image_url ? (
                          <Image
                            unoptimized
                            src={candidate.election_symbol.image_url}
                            alt={candidate.election_symbol.symbol_name}
                            width={44}
                            height={44}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <ImageIcon
                            className="h-5 w-5 text-[var(--dim)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                          {candidate.name}
                        </p>
                        <p className="truncate text-xs text-[var(--primary)]">
                          {candidate.political_party?.party_name ??
                            "Independent"}
                        </p>
                        <p className="truncate text-[11px] text-[var(--dim)]">
                          {candidate.region?.region_name ??
                            `Region #${candidate.region_id}`}
                        </p>
                      </div>

                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                            : "border-[var(--border)]"
                        }`}
                      >
                        {isSelected && (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Cast Action */}
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <Lock
                className="h-3.5 w-3.5 text-[var(--primary)]"
                aria-hidden="true"
              />
              <span>
                {hasNoSavedStation
                  ? "Complete your profile to save a polling station"
                  : hasNoCandidates
                    ? "No candidates in your constituency"
                    : selectedCandidate
                      ? selectedCandidate.name
                      : "Select a candidate"}
              </span>
            </span>
            <button
              type="button"
              disabled={!canOpenConfirm}
              onClick={() => {
                setErrorMessage(null);
                setConfirmModalOpen(true);
              }}
              className="cursor-pointer rounded-lg bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cast Ballot
            </button>
          </div>
        </>
      )}

      {/* Confirmation Modal */}
      {confirmModalOpen && selectedCandidate && savedStation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D0B]/85 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!isCasting) setConfirmModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-ballot-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#10B981]/45 bg-[#111814] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="confirm-ballot-title"
                className="text-base font-semibold text-[#F3F4F6]"
              >
                Confirm Ballot
              </h2>
              <button
                type="button"
                disabled={isCasting}
                onClick={() => setConfirmModalOpen(false)}
                aria-label="Close"
                className="cursor-pointer text-[#9CA3AF] hover:text-[#F3F4F6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-[#1F2E26] bg-[#090D0B] p-3.5 text-sm">
              <p className="text-xs text-[#9CA3AF]">
                {selectedElection.title}
              </p>
              <p className="mt-1 font-semibold text-[#F3F4F6]">
                {selectedCandidate.name}
              </p>
              <p className="text-xs text-[#10B981]">
                {selectedCandidate.political_party?.party_name ?? "Independent"}
              </p>
              <p className="mt-2 text-xs text-[#9CA3AF]">
                Station: {savedStation.name}
              </p>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#291C06]/70 p-3 text-xs text-[#F59E0B]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Once confirmed, your encrypted ballot cannot be changed or
                undone.
              </span>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isCasting}
                onClick={() => setConfirmModalOpen(false)}
                className="cursor-pointer rounded-lg border border-[#1F2E26] bg-[#090D0B] px-4 py-2 text-xs font-medium text-[#9CA3AF] hover:text-[#F3F4F6]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isCasting}
                onClick={handleConfirmCastVote}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#090D0B] hover:bg-[#22C55E] disabled:opacity-60"
              >
                {isCasting && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Confirm &amp; Cast</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

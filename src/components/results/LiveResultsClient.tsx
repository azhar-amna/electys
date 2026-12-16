"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { parsePositiveInt, sanitizePublicError } from "@/lib/validation";
import type {
  CandidateWithRelations,
  Election,
  ElectionStatus,
  PollingStation,
  Region,
  Result,
} from "@/types/database";

interface LiveResultsClientProps {
  elections: Election[];
  initialElectionId: number | null;
  initialCandidates: CandidateWithRelations[];
  initialResults: Result[];
  regions: Region[];
  stations: PollingStation[];
  loadError?: string | null;
}

type RealtimeConnectionState = "CONNECTING" | "LIVE" | "RECONNECTING";

interface RankedCandidate {
  candidate: CandidateWithRelations;
  votes: number;
  percentage: number;
  rank: number;
}
interface RegionalLeaderSummary {
  region: Region;
  leaders: {
    candidate: CandidateWithRelations;
    votes: number;
  }[];
  totalVotes: number;
  percentage: number;
  stationCount: number;
}

function getStatusPillClass(status: ElectionStatus): string {
  if (status === "ACTIVE") return "ems-badge-emerald";
  if (status === "CLOSED") return "ems-badge-danger";
  return "ems-badge-warning";
}

export default function LiveResultsClient({
  elections,
  initialElectionId,
  initialCandidates,
  initialResults,
  regions,
  stations,
  loadError,
}: LiveResultsClientProps) {
  const [selectedElectionId, setSelectedElectionId] = useState<number | null>(
    initialElectionId
  );
  const [selectedRegionId, setSelectedRegionId] = useState<string>("ALL");
  const [selectedStationId, setSelectedStationId] = useState<string>("ALL");

  const [candidates, setCandidates] =
    useState<CandidateWithRelations[]>(initialCandidates);
  const [results, setResults] = useState<Result[]>(initialResults);

  const [isLoadingElection, setIsLoadingElection] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [realtimeState, setRealtimeState] =
    useState<RealtimeConnectionState>("CONNECTING");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    loadError ?? null
  );

  const selectedElection = useMemo(
    () =>
      elections.find((e) => e.election_id === selectedElectionId) ?? null,
    [elections, selectedElectionId]
  );

  async function loadElectionData(electionId: number, showFullLoader: boolean) {
    setErrorMessage(null);
    if (showFullLoader) setIsLoadingElection(true);
    else setIsRefreshing(true);

    try {
      const supabase = createClient();
      const [candidatesRes, resultsRes] = await Promise.all([
        supabase
          .from("candidate")
          .select(
            "*, political_party(*), election_symbol(*), region(*), election(*)"
          )
          .eq("election_id", electionId)
          .order("candidate_id", { ascending: true }),
        supabase.from("result").select("*").eq("election_id", electionId),
      ]);

      if (candidatesRes.error || resultsRes.error) {
        setErrorMessage(
          sanitizePublicError(
            candidatesRes.error ?? resultsRes.error,
            "Unable to fetch results."
          )
        );
        return;
      }

      setCandidates(candidatesRes.data ?? []);
      setResults(resultsRes.data ?? []);
    } catch {
      setErrorMessage("Unable to fetch results.");
    } finally {
      setIsLoadingElection(false);
      setIsRefreshing(false);
    }
  }

  function handleElectionChange(nextIdRaw: string) {
    const nextId = parsePositiveInt(nextIdRaw);
    if (nextId === null) return;
    setSelectedElectionId(nextId);
    setSelectedRegionId("ALL");
    setSelectedStationId("ALL");
    setRealtimeState("CONNECTING");
    void loadElectionData(nextId, true);
  }

  useEffect(() => {
    const validElectionId = parsePositiveInt(selectedElectionId);
    if (validElectionId === null) return;

    const supabase = createClient();

    const channel = supabase
      .channel(`ems-public-results-${validElectionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "result",
          filter: `election_id=eq.${validElectionId}`,
        },
        (payload) => {
          if (
            payload.eventType === "INSERT" ||
            payload.eventType === "UPDATE"
          ) {
            const incoming = payload.new as Result;
            if (!incoming || typeof incoming.result_id !== "number") return;

            setResults((prev) => {
              const idx = prev.findIndex(
                (item) => item.result_id === incoming.result_id
              );
              if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = incoming;
                return updated;
              }
              return [...prev, incoming];
            });
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as Partial<Result>;
            if (typeof removed?.result_id === "number") {
              setResults((prev) =>
                prev.filter((item) => item.result_id !== removed.result_id)
              );
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRealtimeState("LIVE");
        else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setRealtimeState("RECONNECTING");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [selectedElectionId]);

  const availableStations = useMemo(() => {
    if (selectedRegionId === "ALL") return stations;
    const regionNum = Number(selectedRegionId);
    return stations.filter((s) => s.region_id === regionNum);
  }, [selectedRegionId, stations]);

  const filteredCandidates = useMemo(() => {
    if (selectedRegionId === "ALL") return candidates;
    const regionNum = Number(selectedRegionId);
    return candidates.filter((c) => c.region_id === regionNum);
  }, [candidates, selectedRegionId]);

  const { leaderboard, totalVotesCast, reportingStationsCount } =
    useMemo(() => {
      const allowedCandidateIds = new Set(
        filteredCandidates.map((c) => c.candidate_id)
      );
      const allowedStationIds =
        selectedStationId !== "ALL"
          ? new Set([Number(selectedStationId)])
          : selectedRegionId !== "ALL"
            ? new Set(availableStations.map((s) => s.station_id))
            : null;

      const votesMap = new Map<number, number>();
      const reportingStations = new Set<number>();

      for (const row of results) {
        if (!allowedCandidateIds.has(row.candidate_id)) continue;
        if (allowedStationIds && !allowedStationIds.has(row.station_id)) {
          continue;
        }
        const votes = Number(row.total_votes) || 0;
        votesMap.set(
          row.candidate_id,
          (votesMap.get(row.candidate_id) ?? 0) + votes
        );
        if (votes > 0) reportingStations.add(row.station_id);
      }

      const unsorted = filteredCandidates.map((candidate) => ({
        candidate,
        votes: votesMap.get(candidate.candidate_id) ?? 0,
      }));

      const grandTotal = unsorted.reduce((sum, entry) => sum + entry.votes, 0);

      unsorted.sort((a, b) => {
        if (b.votes !== a.votes) return b.votes - a.votes;
        return a.candidate.name.localeCompare(b.candidate.name);
      });

      const ranked: RankedCandidate[] = unsorted.map((entry, idx) => ({
        candidate: entry.candidate,
        votes: entry.votes,
        percentage: grandTotal > 0 ? (entry.votes / grandTotal) * 100 : 0,
        rank: idx + 1,
      }));

      return {
        leaderboard: ranked,
        totalVotesCast: grandTotal,
        reportingStationsCount: reportingStations.size,
      };
    }, [
      availableStations,
      filteredCandidates,
      results,
      selectedRegionId,
      selectedStationId,
    ]);
  // Regional Leaders
const regionalLeaders = useMemo(() => {
  return regions.map((region) => {
    // Find all polling stations belonging to this region
    const regionStations = stations.filter(
      (station) => station.region_id === region.region_id
    );

    const stationIds = new Set(
      regionStations.map((station) => station.station_id)
    );

    // Find candidates contesting in this region
    const regionCandidates = candidates.filter(
      (candidate) => candidate.region_id === region.region_id
    );

    const candidateIds = new Set(
      regionCandidates.map((candidate) => candidate.candidate_id)
    );

    const votesMap = new Map<number, number>();

    // Add votes recorded at stations in this region
    for (const result of results) {
      if (
        !stationIds.has(result.station_id) ||
        !candidateIds.has(result.candidate_id)
      ) {
        continue;
      }

      votesMap.set(
        result.candidate_id,
        (votesMap.get(result.candidate_id) ?? 0) +
          (Number(result.total_votes) || 0)
      );
    }

    const rankedCandidates = regionCandidates
      .map((candidate) => ({
        candidate,
        votes: votesMap.get(candidate.candidate_id) ?? 0,
      }))
      .sort((a, b) => {
        if (b.votes !== a.votes) return b.votes - a.votes;
        return a.candidate.name.localeCompare(b.candidate.name);
      });

    const totalVotes = rankedCandidates.reduce(
      (sum, item) => sum + item.votes,
      0
    );

    const topVotes = rankedCandidates[0]?.votes ?? 0;

    const leaders =
      topVotes > 0
        ? rankedCandidates.filter((item) => item.votes === topVotes)
        : [];

    return {
      region,
      leaders,
      totalVotes,
      percentage:
        totalVotes > 0 ? (topVotes / totalVotes) * 100 : 0,
      stationCount: regionStations.length,
    };
  });
}, [regions, stations, candidates, results]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6">
      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)] sm:text-2xl">
            {selectedElection ? selectedElection.title : "Election Results"}
          </h1>

          <span className="ems-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
            </span>
            <span>{realtimeState === "LIVE" ? "Live" : realtimeState}</span>
          </span>

          {selectedElection && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${getStatusPillClass(
                selectedElection.status
              )}`}
            >
              {selectedElection.status}
            </span>
          )}
        </div>

        {selectedElectionId && (
          <button
            type="button"
            disabled={isRefreshing || isLoadingElection}
            onClick={() => void loadElectionData(selectedElectionId, false)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--primary)] hover:text-[var(--foreground)] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--danger)]/40 bg-[var(--surface-elevated)] px-4 py-2.5 text-xs text-[var(--danger)]"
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

      {elections.length === 0 ? (
        <div className="ems-card p-10 text-center text-sm text-[var(--muted)]">
          No elections published yet.
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Election"
              value={selectedElectionId ? String(selectedElectionId) : ""}
              onChange={(e) => handleElectionChange(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30"focus:border-[var(--primary)] focus:outline-none"
            >
              {elections.map((election) => (
                <option
                  key={election.election_id}
                  value={String(election.election_id)}
                >
                  {election.title} ({election.status})
                </option>
              ))}
            </select>

            <select
              aria-label="Region"
              value={selectedRegionId}
              onChange={(e) => {
                setSelectedRegionId(e.target.value);
                setSelectedStationId("ALL");
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30"focus:border-[var(--primary)] focus:outline-none"
            >
              <option value="ALL">All Regions</option>
              {regions.map((region) => (
                <option key={region.region_id} value={String(region.region_id)}>
                  {region.region_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Polling Station"
              value={selectedStationId}
              onChange={(e) => setSelectedStationId(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30"focus:border-[var(--primary)] focus:outline-none"
            >
              <option value="ALL">All Polling Stations</option>
              {availableStations.map((station) => (
                <option
                  key={station.station_id}
                  value={String(station.station_id)}
                >
                  {station.name}
                </option>
              ))}
            </select>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="ems-card p-4">
              <p className="text-xs text-[var(--muted)]">Total Votes</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#22C55E]">
                {totalVotesCast.toLocaleString()}
              </p>
            </div>
            <div className="ems-card p-4">
              <p className="text-xs text-[var(--muted)]">Candidates</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                {leaderboard.length}
              </p>
            </div>
            <div className="ems-card p-4">
              <p className="text-xs text-[var(--muted)]">Stations Reporting</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                {reportingStationsCount}
              </p>
            </div>
          </div>
          {/* Results Disclaimer */}
<p className="text-xs leading-relaxed text-[var(--muted)]">
  Displayed results are subject to verification and official certification.
</p>
          {/* Regional Leaders */}
<section className="ems-card p-5">
  <div className="mb-4">
    <h2 className="text-lg font-semibold text-[var(--foreground)]">
      Regional Leaders
    </h2>

    <p className="mt-1 text-xs text-[var(--muted)]">
      Leading candidates across all election regions.
      Select a region to view its detailed results.
    </p>
  </div>

  <div className="grid gap-3 sm:grid-cols-2">
    {regionalLeaders.map((item) => {
      const isSelected =
        selectedRegionId === String(item.region.region_id);

      return (
        <button
          key={item.region.region_id}
          type="button"
          onClick={() => {
            setSelectedRegionId(String(item.region.region_id));
            setSelectedStationId("ALL");
          }}
          aria-pressed={isSelected}
          className={`rounded-xl border p-4 text-left transition-colors ${
            isSelected
              ? "border-[var(--primary)] bg-[var(--primary)]/10"
              : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-[var(--foreground)]">
                {item.region.region_name}
              </h3>

              <p className="mt-1 text-xs text-[var(--muted)]">
                {item.region.location ?? "Location not set"}
                {item.region.type
                  ? ` · ${item.region.type}`
                  : ""}
              </p>
            </div>

            <span className="rounded-full bg-[#10B981]/15 px-2 py-1 text-xs text-[#22C55E]">
              {item.stationCount} stations
            </span>
          </div>

          <div className="mt-4 border-t border-[var(--border)] pt-3">
            {item.leaders.length > 0 ? (
              <>
                <p className="text-xs text-[var(--muted)]">
                  {item.leaders.length > 1
                    ? "Tied for Lead"
                    : "Currently Leading"}
                </p>

                {item.leaders.map((leader) => (
                  <div
                    key={leader.candidate.candidate_id}
                    className="mt-2"
                  >
                    <p className="font-semibold text-[var(--foreground)]">
                      {leader.candidate.name}
                    </p>

                    <p className="text-xs text-[#10B981]">
                      {leader.candidate.political_party?.party_name ??
                        "Independent"}
                    </p>
                  </div>
                ))}

                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono text-sm text-[var(--foreground)]">
                    {item.leaders[0].votes.toLocaleString()} votes
                  </span>

                  <span className="font-mono text-sm font-semibold text-[#22C55E]">
                    {item.percentage.toFixed(1)}%
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                No votes recorded yet.
              </p>
            )}
          </div>
        </button>
      );
    })}
  </div>
</section>

{/* Leading Candidate Highlight */}
{leaderboard.length > 0 && leaderboard[0].votes > 0 && (
  <div className="ems-card rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold text-[var(--foreground)]">
        🏆 {leaderboard.length > 1 &&
        leaderboard[0].votes === leaderboard[1].votes
          ? "Tied for Lead"
          : "Currently Leading"}
      </h2>

      <span className="rounded-full bg-[#10B981]/15 px-3 py-1 text-xs font-semibold"style={{ color: "#FFFFFF" }}
>
        {leaderboard[0].percentage.toFixed(1)}%
      </span>
    </div>

    <div className="mt-5 flex items-center gap-5">
      {/* Circular Vote Percentage */}
      <div
        className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full"
        style={{
         background: `conic-gradient(var(--primary) ${Math.min(
  100,
  Math.max(0, leaderboard[0].percentage)
)}%, var(--border) 0)`,
        }}
      >
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--background)]">
          <span className="font-mono text-lg font-bold text-[var(--primary)]">
            {leaderboard[0].percentage.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Leading Candidate Details */}
      <div className="min-w-0">
        <h3 className="truncate text-lg font-bold text-[var(--foreground)]">
          {leaderboard[0].candidate.name}
        </h3>

        <p className="mt-1 text-sm text-[#10B981]">
          {leaderboard[0].candidate.political_party?.party_name ??
            "Independent"}
        </p>

        <p className="mt-2 font-mono text-sm text-[var(--foreground)]">
          {leaderboard[0].votes.toLocaleString()} votes
        </p>
      </div>
    </div>
  </div>
)}


          {/* Standings */}
          <section className="ems-card divide-y divide-[var(--border)] overflow-hidden">
            {isLoadingElection ? (
              <div className="flex items-center justify-center py-12">
                <Loader2
                  className="h-5 w-5 animate-spin text-[#10B981]"
                  aria-hidden="true"
                />
              </div>
            ) : leaderboard.length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--muted)]">
                No candidates found.
              </p>
            ) : (
              leaderboard.map(({ candidate, votes, percentage, rank }) => {
                const isLeader = rank === 1 && votes > 0;
                const barWidth = Math.min(100, Math.max(0, percentage));

                return (
                  <div
                    key={candidate.candidate_id}
                    className={`p-4 ${isLeader ? "bg-[var(--primary)]/5" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-xs font-semibold ${
                            isLeader
                              ? "bg-[var(--primary)] text-white"
                              : "bg-[var(--surface-elevated)] text-[var(--muted)]"
                          }`}
                        >
                          {rank}
                        </span>

                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-[var(--border)] bg-[var(--background)] p-1">
                          {candidate.election_symbol?.image_url ? (
                            <Image
                              unoptimized
                              src={candidate.election_symbol.image_url}
                              alt={candidate.election_symbol.symbol_name}
                              width={36}
                              height={36}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <ImageIcon
                              className="h-4 w-4 text-[#6B7280]"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                            {candidate.name}
                          </p>
                          <p className="truncate text-xs text-[var(--muted)]">
                            <span className="text-[#10B981]">
                              {candidate.political_party?.party_name ??
                                "Independent"}
                            </span>
                            {candidate.region?.region_name
                              ? ` · ${candidate.region.region_name}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <p className="text-base font-semibold text-[var(--foreground)]">
                          {votes.toLocaleString()}
                        </p>
                       <p className="text-xs text-[var(--foreground)]">
                          {percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${candidate.name} vote share`}
                      aria-valuenow={Number(percentage.toFixed(1))}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]"
                    >
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-all duration-500 ease-out"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </>
      )}
    </div>
  );
}

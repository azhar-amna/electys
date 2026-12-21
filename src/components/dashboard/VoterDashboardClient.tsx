"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Vote,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  isValidPastDate,
  isValidPhone,
  parsePositiveInt,
  PROVINCE_OPTIONS,
  sanitizePublicError,
} from "@/lib/validation";
import type {
  Election,
  PollingStation,
  Region,
  VoterWithRegion,
} from "@/types/database";

interface VoterDashboardClientProps {
  initialVoter: VoterWithRegion;
  regions: Region[];
  pollingStations: PollingStation[];
  activeElections: Pick<
    Election,
    "election_id" | "title" | "start_date" | "end_date" | "status"
  >[];
  initialVotedElectionIds: number[];
  regionsError?: string | null;
}

const GENDER_OPTIONS = ["Male", "Female", "Other"] as const;

function getLatestEligibleDob(): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setFullYear(date.getFullYear() - 18);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}
function formatDisplayDate(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function formatRegionLabel(region: Region): string {
  const details = [region.location, region.type].filter(Boolean).join(" • ");
  return details ? `${region.region_name} (${details})` : region.region_name;
}

function formatStationLabel(station: PollingStation): string {
  return station.location
    ? `${station.name} (${station.location})`
    : station.name;
}

export default function VoterDashboardClient({
  initialVoter,
  regions,
  pollingStations,
  activeElections,
  initialVotedElectionIds,
  regionsError,
}: VoterDashboardClientProps) {
  const router = useRouter();

  const [voter, setVoter] = useState<VoterWithRegion>(initialVoter);
  const [votedElectionIds, setVotedElectionIds] = useState<number[]>(
    initialVotedElectionIds
  );

  const [name, setName] = useState(initialVoter.name ?? "");
  const [gender, setGender] = useState(initialVoter.gender ?? "");
  const [dob, setDob] = useState(initialVoter.dob ?? "");
  const [phoneNo, setPhoneNo] = useState(initialVoter.phone_no ?? "");
  const [province, setProvince] = useState(initialVoter.province ?? "");
  const [district, setDistrict] = useState(initialVoter.district ?? "");
  const [regionId, setRegionId] = useState(
    initialVoter.region_id ? String(initialVoter.region_id) : ""
  );
  const [stationId, setStationId] = useState(
    initialVoter.station_id ? String(initialVoter.station_id) : ""
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingStation, setIsSavingStation] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const assignedRegion =
    voter.region ??
    regions.find((item) => item.region_id === voter.region_id) ??
    null;

  const assignedStation =
    voter.polling_station ??
    pollingStations.find((item) => item.station_id === voter.station_id) ??
    null;

  const hasValidSavedStation =
    voter.region_id !== null &&
    voter.station_id !== null &&
    assignedStation !== null &&
    assignedStation.region_id === voter.region_id;

  const isRejected = voter.approval_status === "REJECTED";
  const isApproved =
    voter.profile_completed && voter.approval_status === "APPROVED";
  const isApprovedMissingStation = isApproved && !hasValidSavedStation;
  const isProfileIncomplete =
    !isRejected &&
    (!voter.profile_completed || (!isApproved && !hasValidSavedStation));
  const isPendingApproval =
    voter.profile_completed &&
    voter.approval_status === "PENDING" &&
    hasValidSavedStation;

  const canEditProfile = isProfileIncomplete || isRejected;

  const availableRegionsForForm = useMemo(() => {
    const normalizedProvince = province.trim().toLowerCase();
    if (!normalizedProvince) return [];
    return regions.filter(
      (r) => (r.province ?? "").trim().toLowerCase() === normalizedProvince
    );
  }, [province, regions]);

  const availableStationsForForm = useMemo(() => {
    const parsedRegion = parsePositiveInt(regionId);
    if (parsedRegion === null) return [];
    return pollingStations.filter((s) => s.region_id === parsedRegion);
  }, [pollingStations, regionId]);

  const availableStationsForVoterRegion = useMemo(() => {
    if (voter.region_id === null) return [];
    return pollingStations.filter((s) => s.region_id === voter.region_id);
  }, [pollingStations, voter.region_id]);

  async function handleRefreshStatus() {
    setIsRefreshing(true);
    setFormError(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const [{ data: latestVoter, error }, votedRes] = await Promise.all([
        supabase
          .from("voter")
          .select("*, region(*), polling_station(*)")
          .eq("auth_user_id", user.id)
          .single(),
        supabase.rpc("get_my_voted_elections"),
      ]);

      if (error) {
        setFormError(sanitizePublicError(error, "Unable to refresh status."));
        return;
      }

      if (!votedRes.error && Array.isArray(votedRes.data)) {
        setVotedElectionIds(
          votedRes.data.filter(
            (id): id is number => typeof id === "number" && Number.isInteger(id)
          )
        );
      }

      if (latestVoter) {
        setVoter(latestVoter);
        setName(latestVoter.name ?? "");
        setGender(latestVoter.gender ?? "");
        setDob(latestVoter.dob ?? "");
        setPhoneNo(latestVoter.phone_no ?? "");
        setProvince(latestVoter.province ?? "");
        setDistrict(latestVoter.district ?? "");
        setRegionId(latestVoter.region_id ? String(latestVoter.region_id) : "");
        setStationId(
          latestVoter.station_id ? String(latestVoter.station_id) : ""
        );
      }

      router.refresh();
    } catch {
      setFormError("Unable to refresh status.");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleSaveApprovedStation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const parsedStationId = parsePositiveInt(stationId);
    if (
      parsedStationId === null ||
      !availableStationsForVoterRegion.some(
        (s) => s.station_id === parsedStationId
      )
    ) {
      setFormError("Please select a valid polling station in your region.");
      return;
    }

    setIsSavingStation(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: updatedVoter, error } = await supabase
        .from("voter")
        .update({ station_id: parsedStationId })
        .eq("auth_user_id", user.id)
        .select("*, region(*), polling_station(*)")
        .single();

      if (error) {
        setFormError(
          sanitizePublicError(error, "Unable to save polling station.")
        );
        return;
      }

      if (updatedVoter) setVoter(updatedVoter);
      setSuccessMessage("Polling station saved. You can now access the ballot.");
      router.refresh();
    } catch {
      setFormError("Unable to save polling station.");
    } finally {
      setIsSavingStation(false);
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    const trimmedGender = gender.trim();
    const trimmedDob = dob.trim();
    const trimmedPhone = phoneNo.trim();
    const trimmedProvince = province.trim();
    const trimmedDistrict = district.trim();
    const parsedRegionId = parsePositiveInt(regionId);
    const parsedStationId = parsePositiveInt(stationId);

    if (
      !trimmedName ||
      !trimmedGender ||
      !trimmedDob ||
      !trimmedPhone ||
      !trimmedProvince ||
      !trimmedDistrict ||
      parsedRegionId === null ||
      parsedStationId === null
    ) {
      setFormError(
        "All profile fields, including region and polling station, are required."
      );
      return;
    }

    if (
      !availableRegionsForForm.some((r) => r.region_id === parsedRegionId)
    ) {
      setFormError(
        "Selected electoral region does not belong to the chosen province."
      );
      return;
    }

    if (
      !availableStationsForForm.some((s) => s.station_id === parsedStationId)
    ) {
      setFormError(
        "Selected polling station does not belong to the chosen region."
      );
      return;
    }

    if (
      trimmedName.length > 120 ||
      trimmedProvince.length > 80 ||
      trimmedDistrict.length > 80
    ) {
      setFormError("One or more fields exceed the maximum allowed length.");
      return;
    }
    if (!isValidPastDate(trimmedDob)) {
      setFormError("Enter a valid date of birth.");
      return;
    }

    if (trimmedDob > getLatestEligibleDob()) {
      setFormError("You must be at least 18 years old to register as a voter.");
      return;
    }

    if (!isValidPhone(trimmedPhone)) {
      setFormError("Enter a valid phone number.");
      return;
    }

    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: updatedVoter, error } = await supabase
        .from("voter")
        .update({
          name: trimmedName,
          gender: trimmedGender,
          dob: trimmedDob,
          phone_no: trimmedPhone,
          province: trimmedProvince,
          district: trimmedDistrict,
          region_id: parsedRegionId,
          station_id: parsedStationId,
          profile_completed: true,
          approval_status: "PENDING",
        })
        .eq("auth_user_id", user.id)
        .select("*, region(*), polling_station(*)")
        .single();

      if (error) {
        setFormError(sanitizePublicError(error, "Unable to save profile."));
        return;
      }

      if (updatedVoter) setVoter(updatedVoter);

      setSuccessMessage("Profile submitted for admin approval.");
      router.refresh();
    } catch {
      setFormError("Unable to save profile.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
            Voter Dashboard
          </h1>
          <span className="font-mono text-xs text-[var(--muted)]">{voter.cnic}</span>
        </div>

        <button
          type="button"
          onClick={handleRefreshStatus}
          disabled={isRefreshing}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--primary)]/50 hover:text-[var(--foreground)] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Status Card */}
      {isProfileIncomplete && (
        <div className="flex items-start gap-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--surface-elevated)] p-4">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-[var(--warning)]">
              Profile Incomplete
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Complete your details below to submit for admin verification.
            </p>
          </div>
        </div>
      )}

      {isPendingApproval && (
        <div className="flex items-start gap-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--surface-elevated)] p-4">
          <Clock
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-[var(--warning)]">
              Pending Admin Approval
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Your submitted details are awaiting verification.
            </p>
          </div>
        </div>
      )}

      {isRejected && (
        <div className="flex items-start gap-3 rounded-lg border border-[var(--danger)]/45 bg-[var(--surface-elevated)] p-4">
          <XCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--danger)]">
              Registration Rejected
            </p>
            <p className="text-xs text-[var(--foreground)]">
              {voter.rejection_reason?.trim() || "Please update and resubmit."}
            </p>
          </div>
        </div>
      )}

      {isApproved && (
        <div className="space-y-3 rounded-lg border border-[var(--success)]/50 bg-[var(--surface-elevated)]/70 p-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]"
                aria-hidden="true"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium text-[var(--foreground)]">
                    Approved &amp; Verified Voter
                  </span>
                  {hasValidSavedStation && activeElections.length > 0 && (
                    <span className="rounded-full border border-[var(--success)]/40 bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--success)] uppercase">
                      {activeElections.filter(
                        (e) => !votedElectionIds.includes(e.election_id)
                      ).length > 0
                        ? `${
                            activeElections.filter(
                              (e) => !votedElectionIds.includes(e.election_id)
                            ).length
                          } Open to Vote`
                        : "All Active Voted"}
                    </span>
                  )}
                </div>
                {isApprovedMissingStation ? (
                  <p className="mt-0.5 text-xs text-[var(--warning)]">
                    Select and save your local polling station below to unlock
                    ballot access.
                  </p>
                ) : (
                  activeElections.length === 0 && (
                    <p className="mt-0.5 text-xs text-[var(--muted)]">
                      No active elections right now.
                    </p>
                  )
                )}
              </div>
            </div>

            {hasValidSavedStation && (
              <Link
                href="/ballot"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
              >
                <Vote className="h-4 w-4" aria-hidden="true" />
                <span>Go to Voting Ballot</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {isApprovedMissingStation && (
            <form
              onSubmit={handleSaveApprovedStation}
              className="flex flex-col gap-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--surface)] p-3.5 sm:flex-row sm:items-end"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor="approved-voter-station"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Polling Station (
                  {assignedRegion?.region_name ?? "Your Constituency"})
                </label>
                <select
                  id="approved-voter-station"
                  required
                  disabled={availableStationsForVoterRegion.length === 0}
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none disabled:opacity-60"
                >
                  <option value="" disabled>
                    {availableStationsForVoterRegion.length === 0
                      ? "No polling stations configured in your region"
                      : "Select your polling station"}
                  </option>
                  {availableStationsForVoterRegion.map((station) => (
                    <option
                      key={station.station_id}
                      value={String(station.station_id)}
                    >
                      {formatStationLabel(station)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={
                  isSavingStation ||
                  availableStationsForVoterRegion.length === 0 ||
                  !stationId
                }
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {isSavingStation && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Save Polling Station</span>
              </button>
            </form>
          )}

          {hasValidSavedStation && activeElections.length > 0 && (
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]/80">
              {activeElections.map((election) => {
                const alreadyVoted = votedElectionIds.includes(
                  election.election_id
                );
                return (
                  <div
                    key={election.election_id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <span className="truncate font-medium text-[var(--foreground)]">
                      {election.title}
                    </span>
                    {alreadyVoted ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--success)]/35 bg-[var(--surface-elevated)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--success)] uppercase">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Voted
                      </span>
                    ) : (
                      <Link
                        href={`/ballot?election=${election.election_id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 py-1 font-semibold text-white hover:bg-[var(--primary-hover)]"
                      >
                        <span>Vote</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-[var(--success)]/40 bg-[var(--surface-elevated)]/70 px-4 py-2.5 text-xs text-[var(--success)]"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="cursor-pointer text-[var(--foreground)] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {(formError || regionsError) && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-[var(--danger)]/40 bg-[var(--surface-elevated)] px-4 py-2.5 text-xs text-[var(--danger)]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError ?? regionsError}</span>
          </span>
          {formError && (
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="cursor-pointer hover:underline"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Profile Form OR Read-only Details */}
      {canEditProfile ? (
        <section className="ems-card p-6">
          <h2 className="border-b border-[var(--border)] pb-3 text-sm font-semibold text-[var(--foreground)]">
            {isRejected ? "Update Profile" : "Complete Profile"}
          </h2>

          <form
            onSubmit={handleProfileSubmit}
            noValidate
            className="mt-5 space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="voter-name"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Full Name
                </label>
                <input
                  id="voter-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-gender"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Gender
                </label>
                <select
                  id="voter-gender"
                  required
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  <option value="" disabled>
                    Select
                  </option>
                  {GENDER_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  {gender &&
                    !GENDER_OPTIONS.includes(
                      gender as (typeof GENDER_OPTIONS)[number]
                    ) && <option value={gender}>{gender}</option>}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-dob"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Date of Birth
                </label>
                <input
  id="voter-dob"
  type="date"
  required
  max={getLatestEligibleDob()}
  value={dob}
  onChange={(e) => setDob(e.target.value)}
  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
/>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-phone"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Phone Number
                </label>
                <input
                  id="voter-phone"
                  type="tel"
                  required
                  value={phoneNo}
                  onChange={(e) => setPhoneNo(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] placeholder-[var(--dim)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-province"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Province
                </label>
                <select
                  id="voter-province"
                  required
                  value={province}
                  onChange={(e) => {
                    setProvince(e.target.value);
                    setRegionId("");
                    setStationId("");
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  <option value="" disabled>
                    Select province
                  </option>
                  {PROVINCE_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                  {province &&
                    !PROVINCE_OPTIONS.includes(
                      province as (typeof PROVINCE_OPTIONS)[number]
                    ) && <option value={province}>{province}</option>}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-district"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  District
                </label>
                <input
                  id="voter-district"
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="voter-region"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Region
                </label>
                <select
                  id="voter-region"
                  required
                  disabled={!province || availableRegionsForForm.length === 0}
                  value={regionId}
                  onChange={(e) => {
                    setRegionId(e.target.value);
                    setStationId("");
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none disabled:opacity-60"
                >
                  <option value="" disabled>
                    {!province
                      ? "Select a province first"
                      : availableRegionsForForm.length === 0
                        ? "No regions available in this province"
                        : "Select region"}
                  </option>
                  {availableRegionsForForm.map((region) => (
                    <option
                      key={region.region_id}
                      value={String(region.region_id)}
                    >
                      {formatRegionLabel(region)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="voter-station"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Polling Station
                </label>
                <select
                  id="voter-station"
                  required
                  disabled={!regionId || availableStationsForForm.length === 0}
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none disabled:opacity-60"
                >
                  <option value="" disabled>
                    {!regionId
                      ? "Select a region first"
                      : availableStationsForForm.length === 0
                        ? "No polling stations available in this region"
                        : "Select your polling station"}
                  </option>
                  {availableStationsForForm.map((station) => (
                    <option
                      key={station.station_id}
                      value={String(station.station_id)}
                    >
                      {formatStationLabel(station)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end border-t border-[var(--border)] pt-4">
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  regions.length === 0 ||
                  availableRegionsForForm.length === 0 ||
                  availableStationsForForm.length === 0
                }
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {isSubmitting && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{isRejected ? "Resubmit" : "Submit Profile"}</span>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <section className="ems-card p-6">
          <h2 className="border-b border-[var(--border)] pb-3 text-sm font-semibold text-[var(--foreground)]">
            Voter Details
          </h2>

          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Name", value: voter.name ?? "—" },
              { label: "CNIC", value: voter.cnic, mono: true },
              { label: "Email", value: voter.email },
              { label: "Gender", value: voter.gender ?? "—" },
              { label: "Date of Birth", value: formatDisplayDate(voter.dob) },
              { label: "Phone", value: voter.phone_no ?? "—", mono: true },
              { label: "Province", value: voter.province ?? "—" },
              { label: "District", value: voter.district ?? "—" },
              {
                label: "Region",
                value: assignedRegion
                  ? formatRegionLabel(assignedRegion)
                  : voter.region_id
                    ? `#${voter.region_id}`
                    : "—",
              },
              {
                label: "Polling Station",
                value: assignedStation
                  ? formatStationLabel(assignedStation)
                  : voter.station_id
                    ? `#${voter.station_id}`
                    : "Not assigned",
              },
            ].map((field) => (
              <div
                key={field.label}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <dt className="text-[11px] text-[var(--dim)]">{field.label}</dt>
                <dd
                  className={`mt-1 truncate text-sm font-medium text-[var(--foreground)] ${
                    field.mono ? "font-mono" : ""
                  }`}
                >
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type EmployeeDesignation =
  | "Presiding Officer"
  | "Assistant Presiding Officer"
  | "Polling Officer"
  | "Returning Officer"
  | "Security & Support";

type AssignmentStatus = "ASSIGNED" | "UNASSIGNED";

interface PollingStationOption {
  station_id: number;
  name: string;
  location: string | null;
}

interface EmployeeRecord {
  emp_id: number;
  name: string;
  designation: string | null;
  station_id: number | null;
  polling_station?: {
    station_id: number;
    name: string;
    location: string | null;
  } | null;
}

const DESIGNATION_OPTIONS: EmployeeDesignation[] = [
  "Presiding Officer",
  "Assistant Presiding Officer",
  "Polling Officer",
  "Returning Officer",
  "Security & Support",
];

const STATUS_STYLES: Record<
  AssignmentStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ASSIGNED: {
    label: "Assigned",
    badgeClass: "border-[#10B981]/40 bg-[#052E16]/70 text-[#22C55E]",
    dotClass: "bg-[#22C55E]",
  },
  UNASSIGNED: {
    label: "Reserve",
    badgeClass: "border-[#F59E0B]/40 bg-[#2A1F0D]/70 text-[#FBBF24]",
    dotClass: "bg-[#F59E0B]",
  },
};

export default function AdminEmployeesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [stations, setStations] = useState<PollingStationOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [designationFilter, setDesignationFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Modal & Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [employeeToDelete, setEmployeeToDelete] =
    useState<EmployeeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [name, setName] = useState("");
  const [designation, setDesignation] =
    useState<EmployeeDesignation>("Polling Officer");
  const [stationId, setStationId] = useState<string>("");

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (employeeToDelete && !isDeleting) {
        setEmployeeToDelete(null);
      } else if (isModalOpen && !isSaving) {
        setIsModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [employeeToDelete, isDeleting, isModalOpen, isSaving]);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const [empRes, stationRes] = await Promise.all([
        supabase
          .from("employee")
          .select(
            "emp_id, name, designation, station_id, polling_station(station_id, name, location)"
          )
          .order("emp_id", { ascending: false }),
        supabase
          .from("polling_station")
          .select("station_id, name, location")
          .order("name", { ascending: true }),
      ]);

      if (empRes.error) throw empRes.error;
      if (stationRes.error) throw stationRes.error;

      const normalizedEmployees: EmployeeRecord[] = (empRes.data ?? []).map(
        (row) => {
          const rawStation = Array.isArray(row.polling_station)
            ? row.polling_station[0] ?? null
            : row.polling_station ?? null;

          return {
            emp_id: Number(row.emp_id),
            name: String(row.name ?? ""),
            designation: row.designation ? String(row.designation) : null,
            station_id:
              row.station_id !== null && row.station_id !== undefined
                ? Number(row.station_id)
                : null,
            polling_station: rawStation
              ? {
                  station_id: Number(rawStation.station_id),
                  name: String(rawStation.name ?? ""),
                  location: rawStation.location
                    ? String(rawStation.location)
                    : null,
                }
              : null,
          };
        }
      );

      setEmployees(normalizedEmployees);
      setStations(
        (stationRes.data ?? []).map((st) => ({
          station_id: Number(st.station_id),
          name: String(st.name ?? ""),
          location: st.location ? String(st.location) : null,
        }))
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to load election staff records.";
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Derived KPI metrics
  const stats = useMemo(() => {
    const total = employees.length;
    const assigned = employees.filter((e) => e.station_id !== null).length;
    const unassigned = total - assigned;
    const coveredStations = new Set(
      employees
        .map((e) => e.station_id)
        .filter((id): id is number => id !== null)
    ).size;

    return { total, assigned, unassigned, coveredStations };
  }, [employees]);

  // Filtered staff list
  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      const status: AssignmentStatus =
        emp.station_id !== null ? "ASSIGNED" : "UNASSIGNED";

      const matchesQuery =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        String(emp.emp_id).includes(q) ||
        (emp.designation ?? "").toLowerCase().includes(q) ||
        (emp.polling_station?.name ?? "").toLowerCase().includes(q) ||
        (emp.polling_station?.location ?? "").toLowerCase().includes(q);

      const matchesDesignation =
        designationFilter === "ALL" || emp.designation === designationFilter;
      const matchesStatus =
        statusFilter === "ALL" || status === statusFilter;

      return matchesQuery && matchesDesignation && matchesStatus;
    });
  }, [employees, searchQuery, designationFilter, statusFilter]);

  function resetForm() {
    setName("");
    setDesignation("Polling Officer");
    setStationId("");
    setFormError(null);
  }

  async function handleCreateEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();

    if (trimmedName.length < 3) {
      setFormError("Full name must be at least 3 characters.");
      return;
    }

    setIsSaving(true);
    try {
      const assignedStationId = stationId ? Number(stationId) : null;

      const { error } = await supabase.from("employee").insert({
        name: trimmedName,
        designation,
        station_id: assignedStationId,
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      setIsModalOpen(false);
      resetForm();
      showToast(`${trimmedName} added to election roster.`);
      await fetchData();
    } catch {
      setFormError("Unable to save employee record.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReassignStation(empId: number, nextStationId: string) {
    const cleanStationId = nextStationId ? Number(nextStationId) : null;

    const { error } = await supabase
      .from("employee")
      .update({ station_id: cleanStationId })
      .eq("emp_id", empId);

    if (error) {
      showToast(`Update failed: ${error.message}`);
      return;
    }

    showToast("Polling station assignment updated.");
    await fetchData();
  }

  async function handleConfirmDelete() {
    if (!employeeToDelete) return;

    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from("employee")
        .delete()
        .eq("emp_id", employeeToDelete.emp_id);

      if (error) {
        showToast(`Delete failed: ${error.message}`);
        return;
      }

      const removedName = employeeToDelete.name;
      setEmployeeToDelete(null);
      showToast(`${removedName} removed.`);
      await fetchData();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981] transition-colors hover:text-[#22C55E]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Admin Console</span>
          </Link>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F3F4F6]">
            Election Staff &amp; Employees
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Manage presiding officers, polling agents, and booth assignments
            across regions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#090D0B] transition-colors hover:bg-[#22C55E]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Employee</span>
        </button>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-[#10B981]/40 bg-[#052E16]/70 p-3.5 text-xs text-[#F3F4F6]"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]"
            aria-hidden="true"
          />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      <section
        aria-label="Staff Summary"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="ems-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
            <span>Total Staff</span>
            <Users className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F3F4F6]">
            {stats.total}
          </p>
        </div>

        <div className="ems-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
            <span>Assigned to Booths</span>
            <UserCheck className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#22C55E]">
            {stats.assigned}
          </p>
        </div>

        <div className="ems-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
            <span>Unassigned Reserve</span>
            <Shield className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F3F4F6]">
            {stats.unassigned}
          </p>
        </div>

        <div className="ems-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
            <span>Stations Staffed</span>
            <Building2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F3F4F6]">
            {stats.coveredStations}{" "}
            <span className="text-xs font-normal text-[#9CA3AF]">
              / {stations.length}
            </span>
          </p>
        </div>
      </section>

      {/* Search & Filters */}
      <div className="ems-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by employee ID, name, designation, or polling station..."
            className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] py-2 pr-3 pl-9 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by designation"
          value={designationFilter}
          onChange={(e) => setDesignationFilter(e.target.value)}
          className="rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
        >
          <option value="ALL">All Designations</option>
          {DESIGNATION_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by assignment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="UNASSIGNED">Reserve (Unassigned)</option>
        </select>
      </div>

      {/* Staff Directory Table */}
      <div className="ems-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#9CA3AF]">
            <Loader2
              className="h-5 w-5 animate-spin text-[#10B981]"
              aria-hidden="true"
            />
            <span>Loading election staff roster...</span>
          </div>
        ) : loadError ? (
          <div className="p-6">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#2A0D10] p-3 text-xs text-[#EF4444]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Could not load employee table</p>
                <p className="mt-1 opacity-90">{loadError}</p>
              </div>
            </div>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-[#F3F4F6]">
              No matching employees found
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Adjust your search filters or register a new election staff
              member.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1F2E26] bg-[#090D0B] text-xs font-medium tracking-wider text-[#9CA3AF] uppercase">
                  <th className="px-4 py-3.5">ID</th>
                  <th className="px-4 py-3.5">Employee</th>
                  <th className="px-4 py-3.5">Designation</th>
                  <th className="px-4 py-3.5">Polling Station</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2E26]">
                {filteredEmployees.map((emp) => {
                  const status: AssignmentStatus =
                    emp.station_id !== null ? "ASSIGNED" : "UNASSIGNED";
                  const statusStyle = STATUS_STYLES[status];

                  return (
                    <tr
                      key={emp.emp_id}
                      className="transition-colors hover:bg-[#10B981]/5"
                    >
                      <td className="px-4 py-3.5 font-mono text-xs text-[#9CA3AF]">
                        #{emp.emp_id}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#F3F4F6]">
                          {emp.name}
                        </div>
                        {emp.polling_station?.location && (
                          <div className="text-xs text-[#6B7280]">
                            {emp.polling_station.location}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-md border border-[#1F2E26] bg-[#090D0B] px-2.5 py-1 text-xs font-medium text-[#F3F4F6]">
                          {emp.designation ?? "Unassigned Role"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                            aria-hidden="true"
                          />
                          <select
                            aria-label={`Assign polling station for ${emp.name}`}
                            value={
                              emp.station_id !== null
                                ? String(emp.station_id)
                                : ""
                            }
                            onChange={(e) =>
                              handleReassignStation(emp.emp_id, e.target.value)
                            }
                            className="max-w-[220px] rounded-lg border border-[#1F2E26] bg-[#090D0B] px-2.5 py-1 text-xs text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
                          >
                            <option value="">Unassigned</option>
                            {stations.map((st) => (
                              <option
                                key={st.station_id}
                                value={String(st.station_id)}
                              >
                                {st.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyle.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                          />
                          {statusStyle.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setEmployeeToDelete(emp)}
                          aria-label={`Remove ${emp.name}`}
                          className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-transparent p-1.5 text-[#9CA3AF] transition-colors hover:border-[#EF4444]/40 hover:bg-[#2A0D10] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Employee Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-employee-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="ems-card w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h2
                id="add-employee-title"
                className="text-xl font-semibold tracking-tight text-[#F3F4F6]"
              >
                Register Election Employee
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-[#6B7280] transition-colors hover:text-[#F3F4F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleCreateEmployee}
              noValidate
              className="mt-5 space-y-4"
            >
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#2A0D10] p-3 text-xs text-[#EF4444]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="emp-name"
                  className="block text-xs font-medium text-[#9CA3AF]"
                >
                  Full Name
                </label>
                <input
                  id="emp-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ayesha Siddiqui"
                  className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="emp-designation"
                    className="block text-xs font-medium text-[#9CA3AF]"
                  >
                    Designation
                  </label>
                  <select
                    id="emp-designation"
                    value={designation}
                    onChange={(e) =>
                      setDesignation(e.target.value as EmployeeDesignation)
                    }
                    className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
                  >
                    {DESIGNATION_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="emp-station"
                    className="block text-xs font-medium text-[#9CA3AF]"
                  >
                    Polling Station
                  </label>
                  <select
                    id="emp-station"
                    value={stationId}
                    onChange={(e) => setStationId(e.target.value)}
                    className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
                  >
                    <option value="">Assign later (Reserve)</option>
                    {stations.map((st) => (
                      <option key={st.station_id} value={String(st.station_id)}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="cursor-pointer rounded-lg border border-[#1F2E26] bg-[#090D0B] px-4 py-2 text-sm font-medium text-[#9CA3AF] transition-colors hover:text-[#F3F4F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#090D0B] transition-colors hover:bg-[#22C55E] disabled:opacity-60"
                >
                  {isSaving && (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>Save Employee</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {employeeToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-employee-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="ems-card w-full max-w-sm p-6">
            <h2
              id="delete-employee-title"
              className="text-lg font-semibold tracking-tight text-[#F3F4F6]"
            >
              Remove Election Employee
            </h2>
            <p className="mt-2 text-sm text-[#9CA3AF]">
              Remove{" "}
              <strong className="text-[#F3F4F6]">{employeeToDelete.name}</strong>{" "}
              (<span className="font-mono">#{employeeToDelete.emp_id}</span>)
              from the election staff roster?
            </p>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setEmployeeToDelete(null)}
                className="cursor-pointer rounded-lg border border-[#1F2E26] bg-[#090D0B] px-4 py-2 text-sm font-medium text-[#9CA3AF] transition-colors hover:text-[#F3F4F6] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#EF4444]/40 bg-[#2A0D10] px-4 py-2 text-sm font-semibold text-[#EF4444] transition-colors hover:bg-[#EF4444] hover:text-[#090D0B] disabled:opacity-60"
              >
                {isDeleting && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

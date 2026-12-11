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
import { formatCnic, isValidCnic, isValidEmail } from "@/lib/validation";

type EmployeeRole =
  | "Presiding Officer"
  | "Assistant Presiding Officer"
  | "Polling Officer"
  | "Returning Officer"
  | "Security & Support";

type EmployeeStatus = "ACTIVE" | "ON_DUTY" | "UNASSIGNED";

interface PollingStationOption {
  id: string;
  name: string;
  region_name?: string | null;
}

interface EmployeeRecord {
  id: string;
  full_name: string;
  cnic: string;
  email: string;
  phone: string | null;
  role: EmployeeRole;
  status: EmployeeStatus;
  polling_station_id: string | null;
  polling_station?: {
    id: string;
    name: string;
  } | null;
  created_at?: string;
}

const ROLE_OPTIONS: EmployeeRole[] = [
  "Presiding Officer",
  "Assistant Presiding Officer",
  "Polling Officer",
  "Returning Officer",
  "Security & Support",
];

const STATUS_STYLES: Record<
  EmployeeStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ACTIVE: {
    label: "Assigned",
    badgeClass: "border-[#10B981]/40 bg-[#052E16]/70 text-[#22C55E]",
    dotClass: "bg-[#22C55E]",
  },
  ON_DUTY: {
    label: "On Duty",
    badgeClass: "border-[#10B981]/60 bg-[#052E16] text-[#F3F4F6]",
    dotClass: "bg-[#10B981]",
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
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Modal & Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [employeeToDelete, setEmployeeToDelete] =
    useState<EmployeeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [fullName, setFullName] = useState("");
  const [cnic, setCnic] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<EmployeeRole>("Polling Officer");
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
            "id, full_name, cnic, email, phone, role, status, polling_station_id, created_at, polling_station(id, name)"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("polling_station")
          .select("id, name")
          .order("name", { ascending: true }),
      ]);

      if (empRes.error) throw empRes.error;
      if (stationRes.error) throw stationRes.error;

      const normalizedEmployees: EmployeeRecord[] = (empRes.data ?? []).map(
        (row: Record<string, unknown>) => ({
          id: String(row.id),
          full_name: String(row.full_name ?? ""),
          cnic: String(row.cnic ?? ""),
          email: String(row.email ?? ""),
          phone: row.phone ? String(row.phone) : null,
          role: (row.role as EmployeeRole) || "Polling Officer",
          status:
            (row.status as EmployeeStatus) ||
            (row.polling_station_id ? "ACTIVE" : "UNASSIGNED"),
          polling_station_id: row.polling_station_id
            ? String(row.polling_station_id)
            : null,
          polling_station: Array.isArray(row.polling_station)
            ? (row.polling_station[0] as
                | { id: string; name: string }
                | undefined) ?? null
            : (row.polling_station as { id: string; name: string } | null),
          created_at: row.created_at ? String(row.created_at) : undefined,
        })
      );

      setEmployees(normalizedEmployees);
      setStations((stationRes.data as PollingStationOption[]) ?? []);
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
    const assigned = employees.filter((e) =>
      Boolean(e.polling_station_id)
    ).length;
    const unassigned = total - assigned;
    const coveredStations = new Set(
      employees.map((e) => e.polling_station_id).filter(Boolean)
    ).size;

    return { total, assigned, unassigned, coveredStations };
  }, [employees]);

  // Filtered staff list
  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      const matchesQuery =
        !q ||
        emp.full_name.toLowerCase().includes(q) ||
        emp.cnic.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.phone ?? "").toLowerCase().includes(q) ||
        (emp.polling_station?.name ?? "").toLowerCase().includes(q);

      const matchesRole = roleFilter === "ALL" || emp.role === roleFilter;
      const matchesStatus =
        statusFilter === "ALL" || emp.status === statusFilter;

      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [employees, searchQuery, roleFilter, statusFilter]);

  function resetForm() {
    setFullName("");
    setCnic("");
    setEmail("");
    setPhone("");
    setRole("Polling Officer");
    setStationId("");
    setFormError(null);
  }

  async function handleCreateEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const trimmedName = fullName.trim();
    const normalizedCnic = formatCnic(cnic.trim());
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 3) {
      setFormError("Full name must be at least 3 characters.");
      return;
    }

    if (!isValidCnic(normalizedCnic)) {
      setFormError("CNIC must match 12345-1234567-1.");
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setFormError("Enter a valid email address.");
      return;
    }

    if (
      employees.some(
        (e) =>
          e.cnic === normalizedCnic ||
          e.email.toLowerCase() === normalizedEmail
      )
    ) {
      setFormError("An employee with this CNIC or email is already registered.");
      return;
    }

    setIsSaving(true);
    try {
      const assignedStationId = stationId || null;
      const computedStatus: EmployeeStatus = assignedStationId
        ? "ACTIVE"
        : "UNASSIGNED";

      const { error } = await supabase.from("employee").insert({
        full_name: trimmedName,
        cnic: normalizedCnic,
        email: normalizedEmail,
        phone: trimmedPhone || null,
        role,
        polling_station_id: assignedStationId,
        status: computedStatus,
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

  async function handleReassignStation(
    employeeId: string,
    nextStationId: string
  ) {
    const cleanStationId = nextStationId || null;
    const nextStatus: EmployeeStatus = cleanStationId ? "ACTIVE" : "UNASSIGNED";

    const { error } = await supabase
      .from("employee")
      .update({
        polling_station_id: cleanStationId,
        status: nextStatus,
      })
      .eq("id", employeeId);

    if (error) {
      showToast(`Update failed: ${error.message}`);
      return;
    }

    showToast("Polling station assignment updated.");
    await fetchData();
  }

  async function handleToggleDutyStatus(employee: EmployeeRecord) {
    if (!employee.polling_station_id) return;
    const nextStatus: EmployeeStatus =
      employee.status === "ON_DUTY" ? "ACTIVE" : "ON_DUTY";

    const { error } = await supabase
      .from("employee")
      .update({ status: nextStatus })
      .eq("id", employee.id);

    if (error) {
      showToast(`Status update failed: ${error.message}`);
      return;
    }

    showToast(
      `${employee.full_name} marked as ${STATUS_STYLES[nextStatus].label}.`
    );
    await fetchData();
  }

  async function handleConfirmDelete() {
    if (!employeeToDelete) return;

    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from("employee")
        .delete()
        .eq("id", employeeToDelete.id);

      if (error) {
        showToast(`Delete failed: ${error.message}`);
        return;
      }

      const removedName = employeeToDelete.full_name;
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
            placeholder="Search by name, CNIC, email, phone, or polling station..."
            className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] py-2 pr-3 pl-9 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
        >
          <option value="ALL">All Roles</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {r}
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
          <option value="ACTIVE">Assigned (Active)</option>
          <option value="ON_DUTY">On Duty</option>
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
                  <th className="px-4 py-3.5">Employee</th>
                  <th className="px-4 py-3.5">CNIC</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Polling Station</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2E26]">
                {filteredEmployees.map((emp) => {
                  const statusStyle = STATUS_STYLES[emp.status];
                  return (
                    <tr
                      key={emp.id}
                      className="transition-colors hover:bg-[#10B981]/5"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#F3F4F6]">
                          {emp.full_name}
                        </div>
                        <div className="text-xs text-[#9CA3AF]">{emp.email}</div>
                        {emp.phone && (
                          <div className="font-mono text-xs text-[#6B7280]">
                            {emp.phone}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-[#F3F4F6]">
                        {emp.cnic}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-md border border-[#1F2E26] bg-[#090D0B] px-2.5 py-1 text-xs font-medium text-[#F3F4F6]">
                          {emp.role}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                            aria-hidden="true"
                          />
                          <select
                            aria-label={`Assign polling station for ${emp.full_name}`}
                            value={emp.polling_station_id ?? ""}
                            onChange={(e) =>
                              handleReassignStation(emp.id, e.target.value)
                            }
                            className="max-w-[200px] rounded-lg border border-[#1F2E26] bg-[#090D0B] px-2.5 py-1 text-xs text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
                          >
                            <option value="">Unassigned</option>
                            {stations.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {emp.polling_station_id ? (
                          <button
                            type="button"
                            onClick={() => handleToggleDutyStatus(emp)}
                            title="Click to toggle Assigned / On Duty"
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-85 ${statusStyle.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                            />
                            {statusStyle.label}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyle.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`}
                            />
                            {statusStyle.label}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setEmployeeToDelete(emp)}
                          aria-label={`Remove ${emp.full_name}`}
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
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ayesha Siddiqui"
                  className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="emp-cnic"
                    className="block text-xs font-medium text-[#9CA3AF]"
                  >
                    CNIC
                  </label>
                  <input
                    id="emp-cnic"
                    type="text"
                    inputMode="numeric"
                    maxLength={15}
                    required
                    value={cnic}
                    onChange={(e) => setCnic(formatCnic(e.target.value))}
                    placeholder="12345-1234567-1"
                    className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 font-mono text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="emp-phone"
                    className="block text-xs font-medium text-[#9CA3AF]"
                  >
                    Phone (Optional)
                  </label>
                  <input
                    id="emp-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="emp-email"
                  className="block text-xs font-medium text-[#9CA3AF]"
                >
                  Official Email
                </label>
                <input
                  id="emp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@electys.gov.pk"
                  className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="emp-role"
                    className="block text-xs font-medium text-[#9CA3AF]"
                  >
                    Designation / Role
                  </label>
                  <select
                    id="emp-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as EmployeeRole)}
                    className="w-full rounded-lg border border-[#1F2E26] bg-[#090D0B] px-3 py-2 text-sm text-[#F3F4F6] focus:border-[#10B981] focus:outline-none"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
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
                      <option key={st.id} value={st.id}>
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
              <strong className="text-[#F3F4F6]">
                {employeeToDelete.full_name}
              </strong>{" "}
              (<span className="font-mono">{employeeToDelete.cnic}</span>) from
              the election staff roster?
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

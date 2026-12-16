"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  UserCheck,
  Users,
} from "lucide-react";

interface AdminNavLink {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

const ADMIN_NAV_LINKS: AdminNavLink[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/voters", label: "Voters", icon: UserCheck },
  { href: "/admin/elections", label: "Elections", icon: SlidersHorizontal },
  { href: "/admin/candidates", label: "Candidates", icon: Users },
  { href: "/admin/employees", label: "Employees", icon: Briefcase },
];
export default function AdminSidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  function isActive(link: AdminNavLink) {
    if (link.exact) return pathname === link.href;
    return pathname === link.href || pathname.startsWith(`${link.href}/`);
  }

  return (
    <>
      {/* Mobile Compact Horizontal Nav */}
      <div className="px-4 pt-2 sm:px-6 lg:hidden">
        <nav
          aria-label="Admin navigation"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--background-alt)] p-1.5"
        >
          {ADMIN_NAV_LINKS.map((link) => {
            const Icon = link.icon;
            const active = isActive(link);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border)] bg-[var(--background-alt)] transition-[width] duration-200 lg:flex lg:flex-col ${
          collapsed ? "w-14" : "w-52"
        }`}
      >
        <div className="sticky top-[4.5rem] flex flex-col gap-3 p-2.5">
          <div
            className={`flex items-center ${
              collapsed ? "justify-center" : "justify-between px-2"
            }`}
          >
            {!collapsed && (
              <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--dim)] uppercase">
                Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <nav aria-label="Admin navigation" className="flex flex-col gap-1">
            {ADMIN_NAV_LINKS.map((link) => {
              const Icon = link.icon;
              const active = isActive(link);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  title={collapsed ? link.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center rounded-md text-sm font-medium transition-colors ${
                    collapsed
                      ? "h-9 w-9 justify-center mx-auto"
                      : "gap-2.5 px-2.5 py-2"
                  } ${
                    active
                      ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{link.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}

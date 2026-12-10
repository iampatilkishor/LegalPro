/**
 * Single source of truth for what each role can open in the UI.
 *
 * This only controls the sidebar, redirects and page guards.
 * The real security is Row Level Security in the database
 * (supabase/migrations/20261011000000_init_schema.sql).
 */

export const ROLES = ["admin", "drafting", "accounts", "registration"];

export const ROLE_LABELS = {
  admin: "Admin",
  drafting: "Drafting",
  accounts: "Accounts",
  registration: "Registration",
};

/** permission → roles that have it */
export const PERMISSIONS = {
  "admin.access": ["admin"],
  "drafting.view": ["admin", "drafting", "accounts"],
  "drafting.edit": ["admin", "drafting"],
  "accounting.view": ["admin", "accounts"],
  "appointments.view": ["admin", "accounts"],
  "registration.view": ["admin", "registration"],
  "meetings.view": ["admin", "accounts"],
};

export function can(role, permission) {
  return Boolean(role && PERMISSIONS[permission]?.includes(role));
}

/** Where each role lands after login. */
export const HOME_BY_ROLE = {
  admin: "/admin/dashboard",
  drafting: "/drafting",
  accounts: "/accounting",
  registration: "/registration",
};

export function homeFor(role) {
  return HOME_BY_ROLE[role] ?? "/no-access";
}

/**
 * Sidebar sections. Each item needs a permission; the sidebar shows
 * only what the user's role allows.
 */
export const NAV = [
  {
    title: "Work",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: "LayoutDashboard", perm: "admin.access" },
      { href: "/drafting", label: "Drafting", icon: "FilePen", perm: "drafting.view" },
      { href: "/accounting", label: "Accounting", icon: "IndianRupee", perm: "accounting.view" },
      { href: "/appointments", label: "Appointments", icon: "CalendarClock", perm: "appointments.view" },
      { href: "/registration", label: "Registration", icon: "Stamp", perm: "registration.view" },
      { href: "/meetings", label: "Meetings", icon: "Users", perm: "meetings.view" },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/admin/users", label: "Users", icon: "UserCog", perm: "admin.access" },
      { href: "/admin/projects", label: "Projects", icon: "Building2", perm: "admin.access" },
      { href: "/admin/offices", label: "SRO Offices", icon: "Landmark", perm: "admin.access" },
      { href: "/admin/fee-masters", label: "Fee Masters", icon: "ListChecks", perm: "admin.access" },
      { href: "/admin/activity-log", label: "Activity Log", icon: "History", perm: "admin.access" },
    ],
  },
];

/** URL prefix → permission needed. Checked in proxy.js before a page renders. */
export const ROUTE_PERMS = [
  ["/admin", "admin.access"],
  ["/drafting", "drafting.view"],
  ["/accounting", "accounting.view"],
  ["/appointments", "appointments.view"],
  ["/registration", "registration.view"],
  ["/meetings", "meetings.view"],
];

export function permForPath(pathname) {
  const hit = ROUTE_PERMS.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(prefix + "/")
  );
  return hit?.[1] ?? null;
}

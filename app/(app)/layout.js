import { redirect } from "next/navigation";
import Sidebar from "@/components/sidebar";
import { getCurrentUser } from "@/lib/auth/session";
import { NAV, ROLE_LABELS, can } from "@/lib/auth/roles";

// Shared shell for every signed-in page.
export default async function AppLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.role) redirect("/no-access");

  // Only the links this role may open.
  const sections = NAV.map((s) => ({
    title: s.title,
    items: s.items.filter((i) => can(user.role, i.perm)),
  })).filter((s) => s.items.length > 0);

  return (
    <div className="md:flex">
      <Sidebar sections={sections} user={user} roleLabel={ROLE_LABELS[user.role]} />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}

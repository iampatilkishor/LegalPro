import PageHeader from "@/components/page-header";
import { Alert } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import UsersView from "./users-view";

export const metadata = { title: "Users · LegalPro" };

export default async function UsersPage() {
  const me = await requirePerm("admin.access");
  const supabase = await createClient();

  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, name, email, phone, role, active, created_at")
    .order("active", { ascending: false })
    .order("name");

  return (
    <>
      <PageHeader title="Users" description="Staff who can sign in, and what each one can see" />
      {error ? (
        <Alert>Couldn't load users: {error.message}</Alert>
      ) : (
        <UsersView users={users} meId={me.id} />
      )}
    </>
  );
}

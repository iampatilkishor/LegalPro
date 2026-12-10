import { signOut } from "@/lib/actions/auth";

export const metadata = { title: "No access · LegalPro" };

// Shown when a user can sign in but has no role: their profile is missing,
// they were deactivated, or the Custom Access Token hook isn't enabled.
export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Your account has no access yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ask your admin to set up or reactivate your account, then sign in again.
        </p>
        <form action={signOut} className="mt-5">
          <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}

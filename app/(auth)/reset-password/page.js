import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import ResetForm from "./reset-form";

export const metadata = { title: "New password · LegalPro" };

/** Reached from the email link (signed in by /auth/confirm), or from "Change password". */
export default async function ResetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=link");

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white">
            LP
          </div>
          <h1 className="text-xl font-semibold">Set a new password</h1>
          <p className="mt-1 text-sm text-slate-500">For {user.email}</p>
        </div>
        <ResetForm />
      </div>
    </main>
  );
}

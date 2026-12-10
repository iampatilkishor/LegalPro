import Link from "next/link";
import ForgotForm from "./forgot-form";

export const metadata = { title: "Forgot password · LegalPro" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white">
            LP
          </div>
          <h1 className="text-xl font-semibold">Reset your password</h1>
          <p className="mt-1 text-sm text-slate-500">We'll email you a link to set a new one.</p>
        </div>
        <ForgotForm />
        <p className="mt-6 text-center text-sm">
          <Link href="/login" className="text-brand-700 hover:underline">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}

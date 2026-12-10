import LoginForm from "./login-form";

export const metadata = { title: "Sign in · LegalPro" };

export default async function LoginPage({ searchParams }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white">
            LP
          </div>
          <h1 className="text-xl font-semibold">Sign in to LegalPro</h1>
          <p className="mt-1 text-sm text-slate-500">Use the account your admin created for you.</p>
        </div>
        {error === "link" && (
          <p role="alert" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            That reset link has expired or was already used. Use “Forgot password?” to get a new one.
          </p>
        )}
        <LoginForm />
      </div>
    </main>
  );
}

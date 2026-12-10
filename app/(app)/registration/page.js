import PageHeader from "@/components/page-header";
import ComingSoon from "@/components/coming-soon";
import { requirePerm } from "@/lib/auth/session";

export const metadata = { title: "Registration · LegalPro" };

export default async function RegistrationPage() {
  await requirePerm("registration.view");

  return (
    <>
      <PageHeader title="Registration" description="Your assigned cases" />
      <ComingSoon items={["SRO / execution updates", "Registration completion", "Document handover", "Field expenses"]} />
    </>
  );
}

import PageHeader from "@/components/page-header";
import ComingSoon from "@/components/coming-soon";
import { requirePerm } from "@/lib/auth/session";

export const metadata = { title: "Meetings · LegalPro" };

export default async function MeetingsPage() {
  await requirePerm("meetings.view");

  return (
    <>
      <PageHeader title="Meetings" description="Walk-in consultations" />
      <ComingSoon items={["Customer, date and time, purpose", "Charges and payment status"]} />
    </>
  );
}

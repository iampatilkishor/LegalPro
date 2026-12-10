import PageHeader from "@/components/page-header";
import ComingSoon from "@/components/coming-soon";
import { requirePerm } from "@/lib/auth/session";

export const metadata = { title: "Appointments · LegalPro" };

export default async function AppointmentsPage() {
  await requirePerm("appointments.view");

  return (
    <>
      <PageHeader title="Appointments" description="SRO appointments" />
      <ComingSoon items={["Book / reschedule appointment", "Assign field officer", "Share with client"]} />
    </>
  );
}

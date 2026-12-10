import PageHeader from "@/components/page-header";
import ComingSoon from "@/components/coming-soon";
import { requirePerm } from "@/lib/auth/session";

export const metadata = { title: "Dashboard · LegalPro" };

export default async function AdminDashboardPage() {
  await requirePerm("admin.access");

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of all cases and money" />
      <ComingSoon items={["Cases by status", "Pending balances", "Today's SRO appointments", "Recent activity"]} />
    </>
  );
}

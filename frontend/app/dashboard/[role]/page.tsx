import { notFound } from "next/navigation";
import { pageUser } from "@/server/auth";
import { platformSettings } from "@/server/catalog";
import { Header } from "@/components/marketplace/header";
import { DashboardView } from "@/components/marketplace/dashboard";
import { HostPanel } from "@/components/marketplace/host-panel";

export default async function RoleDashboard({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!["customer", "expert", "host"].includes(role)) notFound();
  const user = await pageUser([role === "expert" ? "EXPERT" : role === "host" ? "HOST" : "CUSTOMER"]);

  if (role === "host") {
    return (
      <>
        <Header brand={(await platformSettings()).brand} user={user} />
        <HostPanel user={user} />
      </>
    );
  }

  return (
    <>
      <Header brand={(await platformSettings()).brand} user={user} />
      <DashboardView user={user} />
    </>
  );
}

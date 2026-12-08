import { pageUser } from "@/server/auth";
import { platformSettings } from "@/server/catalog";
import { Header } from "@/components/marketplace/header";
import { DashboardView } from "@/components/marketplace/dashboard";
export default async function Admin() {
  const user = await pageUser(["ADMIN"]);
  return (
    <>
      <Header brand={(await platformSettings()).brand} user={user} />
      <DashboardView user={user} />
    </>
  );
}

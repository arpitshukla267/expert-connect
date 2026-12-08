import { Marketplace } from "@/components/marketplace/marketplace";
import { listExperts, listWorkshops, platformSettings } from "@/server/catalog";
import { currentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [experts, workshops, settings, user] = await Promise.all([
    listExperts(),
    listWorkshops(),
    platformSettings(),
    currentUser(),
  ]);
  const savedIds: string[] = [];

  return (
    <Marketplace
      experts={experts}
      workshops={workshops}
      settings={settings}
      user={user}
      savedIds={savedIds}
    />
  );
}

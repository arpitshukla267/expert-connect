import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarDays, UsersRound } from "lucide-react";
import { currentUser } from "@/server/auth";
import { listWorkshops, platformSettings } from "@/server/catalog";
import { Header } from "@/components/marketplace/header";
import { WorkshopBooking } from "@/components/marketplace/workshop-booking";
import { dateTime, money } from "@/lib/domain";
export default async function WorkshopDetail({ params }: { params: Promise<{ slug: string }> }) {
  const w = (
    await listWorkshops("w.slug=? AND w.published=1 AND e.status='APPROVED'", [(await params).slug])
  )[0];
  if (!w) notFound();
  const user = await currentUser(),
    settings = await platformSettings();
  return (
    <>
      <Header brand={settings.brand} user={user} />
      <main className="shell detail-page">
        <Link href="/#workshops" className="back-link">
          <ArrowLeft size={16} />
          All workshops
        </Link>
        <div className="profile-layout">
          <section className="workshop-detail">
            <span className="eyebrow">BIG IDEAS. SMALL GROUPS.</span>
            <h1>{w.title}</h1>
            <p className="profile-headline">With {w.expert_name}</p>
            <div className="profile-facts">
              <span>
                <CalendarDays />
                {dateTime(w.start_at)}
              </span>
              <span>
                <UsersRound />
                {w.capacity - w.booked} seats available
              </span>
            </div>
            <h2>A new perspective awaits.</h2>
            <p className="long-copy">{w.description}</p>
          </section>
          <aside className="panel">
            <h2>
              {money(w.price)} <span className="muted small">per person</span>
            </h2>
            <p className="muted">{w.duration} minutes · Small-group workshop</p>
            <WorkshopBooking id={w.id} signedIn={!!user} price={w.price} />
          </aside>
        </div>
      </main>
    </>
  );
}

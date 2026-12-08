import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  BriefcaseBusiness,
  Globe,
  GraduationCap,
  Star,
  Video,
} from "lucide-react";
import { Header } from "@/components/marketplace/header";
import { SessionPlanner } from "@/components/marketplace/session-planner";
import { currentUser } from "@/server/auth";
import { expertBySlug, expertReviews, platformSettings } from "@/server/catalog";
import { dateTime } from "@/lib/domain";
export const dynamic = "force-dynamic";
export default async function ExpertProfile({ params }: { params: Promise<{ slug: string }> }) {
  const expert = await expertBySlug((await params).slug);
  if (!expert) notFound();
  const [reviews, settings, user] = await Promise.all([
    expertReviews(expert.id),
    platformSettings(),
    currentUser(),
  ]);
  return (
    <>
      <Header brand={settings.brand} user={user} />
      <main className="shell detail-page">
        <Link href="/#experts" className="back-link">
          <ArrowLeft size={16} />
          All experts
        </Link>
        <div className="profile-layout">
          <div>
            <div className="profile-hero">
              {expert.photo ? (
                <img className="profile-photo" src={expert.photo} alt={expert.name} />
              ) : (
                <div className="profile-photo portrait-initials">
                  {expert.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </div>
              )}
              <div className="profile-intro">
                <span className="status-tag">
                  <BadgeCheck size={15} />
                  Approved consultant
                </span>
                <h1>{expert.name}</h1>
                <p className="profile-headline">{expert.headline}</p>
                <div className="profile-facts">
                  <span>
                    <Star fill="currentColor" />
                    {expert.review_count
                      ? `${expert.rating.toFixed(1)} · ${expert.review_count} reviews`
                      : "New expert"}
                  </span>
                  <span>
                    <BriefcaseBusiness />
                    {expert.experience} years of experience
                  </span>
                  <span>
                    <Video />
                    {expert.sessions} completed sessions
                  </span>
                </div>
                <div className="skill-list">
                  {expert.skills.map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>
              </div>
            </div>
            <nav className="profile-tabs">
              <a href="#about">About</a>
              <a href="#experience">Experience</a>
              <a href="#reviews">Reviews</a>
            </nav>
            <section id="about" className="profile-section">
              <p className="eyebrow">A LITTLE ABOUT ME</p>
              <h2>Experience you can build on.</h2>
              <p className="long-copy">{expert.bio}</p>
              <div className="profile-facts">
                <span>
                  <Globe />
                  {expert.languages.join(", ")}
                </span>
                <span>
                  <Video />
                  Private video consultation
                </span>
              </div>
            </section>
            <section id="experience" className="profile-section">
              <h2>Background & expertise</h2>
              {[
                ["Education", expert.education],
                ["Experience", expert.companies],
                ["Certifications", expert.certifications],
              ]
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div className="credential-row" key={label}>
                    <GraduationCap size={20} />
                    <div>
                      <h3>{label}</h3>
                      <p>{value}</p>
                    </div>
                  </div>
                ))}
              {expert.portfolio && (
                <a className="text-link" href={expert.portfolio} target="_blank" rel="noreferrer">
                  Explore portfolio ↗
                </a>
              )}
            </section>
            <section id="reviews" className="profile-section">
              <h2>Good conversations leave a mark.</h2>
              <p className="muted">Reviews from completed sessions.</p>
              {reviews.length ? (
                reviews.map((r) => (
                  <article key={r.id} className="review-card">
                    <div>
                      <b>{r.name}</b>
                      <span>
                        <Star size={14} fill="currentColor" />
                        {r.rating}
                      </span>
                    </div>
                    <p>{r.body}</p>
                    <small>{dateTime(r.created_at)}</small>
                  </article>
                ))
              ) : (
                <p className="empty-inline">
                  Be the first to share your experience after a session.
                </p>
              )}
            </section>
          </div>
          <aside>
            <SessionPlanner expert={expert} settings={settings} user={user} />
          </aside>
        </div>
      </main>
    </>
  );
}

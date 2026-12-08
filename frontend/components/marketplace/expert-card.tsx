"use client";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Heart, Star } from "lucide-react";
import { Expert, money } from "@/lib/domain";
export function ExpertCard({
  expert,
  saved = false,
  onSave,
}: {
  expert: Expert;
  saved?: boolean;
  onSave?: () => void;
}) {
  const service = expert.services.find((s) => s.duration === 30) || expert.services[0];
  return (
    <article className="expert-card">
      <div className="portrait-wrap">
        <Link
          href={`/expert/${expert.slug}`}
          className="portrait-link"
          aria-label={`View ${expert.name}'s profile`}
        >
          {expert.photo ? (
            <img src={expert.photo} alt={expert.name} width={700} height={700} />
          ) : (
            <span className="portrait-initials">
              {expert.name
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </span>
          )}
        </Link>
        <span className="portrait-label">
          <BadgeCheck size={14} />
          {expert.rating >= 4.8 ? "Top rated" : "Approved expert"}
        </span>
        {onSave && (
          <button
            className={`save-button ${saved ? "is-saved" : ""}`}
            onClick={onSave}
            aria-label={`${saved ? "Unsave" : "Save"} ${expert.name}`}
            aria-pressed={saved}
          >
            <Heart size={20} fill={saved ? "currentColor" : "none"} />
          </button>
        )}
        <span className="availability-badge is-available">
          <i />
          One-to-one sessions
        </span>
      </div>
      <div className="expert-copy">
        <div className="name-row">
          <Link href={`/expert/${expert.slug}`} className="expert-name">
            {expert.name}
          </Link>
          <span className="rating">
            <Star size={13} fill="currentColor" />
            {expert.review_count ? expert.rating.toFixed(1) : "New"}
          </span>
        </div>
        <p className="expert-role">{expert.headline}</p>
        <p className="expert-meta">
          {expert.experience} years of experience · {expert.review_count} reviews
        </p>
        <div className="skill-list">
          {expert.skills.slice(0, 2).map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <Link
          href={`/expert/${expert.slug}`}
          className="card-bottom"
          aria-label={
            service
              ? `${expert.name}: ${money(service.price)} for ${service.duration} minutes. View profile.`
              : `View ${expert.name}'s profile`
          }
        >
          <div>
            {service ? (
              <>
                <span className="price">{money(service.price)}</span>
                <span className="price-unit"> / {service.duration} min</span>
              </>
            ) : (
              <span className="price-unit">Sessions coming soon</span>
            )}
          </div>
          <span className="card-arrow" aria-hidden="true">
            <ArrowUpRight size={20} />
          </span>
        </Link>
      </div>
    </article>
  );
}

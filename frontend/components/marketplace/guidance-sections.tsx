"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  Code2,
  Compass,
  Globe,
  MessageCircle,
  Search,
  ShieldCheck,
  UserRound,
  WalletCards,
} from "lucide-react";
import { guidanceAreas, guidanceSteps } from "@/lib/guidance";

export const guidanceIcons: Record<string, typeof Search> = {
  Finance: WalletCards,
  Business: BriefcaseBusiness,
  "Career & Jobs": Compass,
  Skills: Code2,
  "Online Earning": Globe,
  Legal: ShieldCheck,
};

export function GuidanceAreas({ onExplore }: { onExplore: (category: string) => void }) {
  return (
    <section className="shell guidance-section" id="guidance">
      <div className="section-heading">
        <div>
          <p className="eyebrow">SIX AREAS. ONE PLACE TO FIND THE RIGHT PERSON.</p>
          <h2>What do you need guidance with?</h2>
        </div>
      </div>
      <div className="guidance-grid">
        {guidanceAreas.map((area, i) => {
          const Icon = guidanceIcons[area.name];
          return (
            <article className={`guidance-card guidance-tone-${i}`} key={area.name}>
              <div className="guidance-card-top">
                <span className="guidance-icon">
                  <Icon size={24} />
                </span>
                <span className="eyebrow">{area.name}</span>
              </div>
              <h3>{area.title}</h3>
              <p>{area.description}</p>
              <details className="guidance-topics">
                <summary>
                  Consult for <span>{area.topics.length} specialisations</span>
                </summary>
                <ul>
                  {area.topics.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
              </details>
              <button className="guidance-explore" onClick={() => onExplore(area.name)}>
                {area.cta}
                <ArrowUpRight size={17} />
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function GuidanceStory({
  onExplore,
  brand,
}: {
  onExplore: (category: string) => void;
  brand: string;
}) {
  return (
    <>
      <section className="question-section">
        <div className="shell question-layout">
          <div>
            <p className="eyebrow">SOMETIMES THE QUESTION IS SIMPLE.</p>
            <h2>The Decision Isn’t.</h2>
            <p>These are not always questions that need another blog or another video.</p>
            <h3>Sometimes they need context.</h3>
            <p>And context comes from a real conversation.</p>
            <button className="action-button dark" onClick={() => onExplore("All experts")}>
              Speak With an Expert
              <ArrowUpRight size={17} />
            </button>
          </div>
          <div className="question-list">
            {guidanceAreas.map((area) => (
              <button key={area.name} onClick={() => onExplore(area.name)}>
                <MessageCircle size={18} />
                <span>“{area.question}”</span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="shell guidance-section guidance-choice">
        <div>
          <p className="eyebrow">BUILT AROUND YOUR QUESTION</p>
          <h2>
            Start With What You Need —<br />
            Not With Who You Know.
          </h2>
          <p>
            Finding professional guidance can mean asking friends for contacts, searching
            directories or waiting for referrals. {brand} simplifies that.
          </p>
          <p>
            Tell us the area where you need help. See relevant professionals, review their profiles
            and choose who you want to speak with.
          </p>
        </div>
        <div className="choice-panel">
          <p className="eyebrow">YOUR CONSULTATION, YOUR CHOICE</p>
          <h3>Choose the person before you choose the advice.</h3>
          <ul>
            {[
              "Professional experience",
              "Area of expertise",
              "Languages",
              "Consultation fee",
              "User ratings & reviews",
              "Availability",
              "Profile approval status",
            ].map((label) => (
              <li key={label}>
                <Check size={16} />
                {label}
              </li>
            ))}
          </ul>
          <p>You stay in control of who you speak with.</p>
          <button className="text-link" onClick={() => onExplore("All experts")}>
            Browse Experts →
          </button>
        </div>
      </section>
      <section id="how" className="shell how-section guidance-how">
        <div className="center-heading">
          <p className="eyebrow">HOW {brand.toUpperCase()} WORKS</p>
          <h2>Three steps. One direct conversation.</h2>
        </div>
        <div className="steps-grid">
          {guidanceSteps.map((step, i) => {
            const Icon = [Search, UserRound, MessageCircle][i];
            return (
              <article key={step.title}>
                <span className="step-icon">
                  <Icon size={25} />
                </span>
                <span className="step-number">0{i + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            );
          })}
        </div>
        <div className="guidance-center-action">
          <button className="action-button" onClick={() => onExplore("All experts")}>
            Find My Expert
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
      <section className="shell guidance-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">REAL SITUATIONS. RELEVANT EXPERTS.</p>
            <h2>You may come to {brand} when…</h2>
          </div>
        </div>
        <div className="situations-grid">
          {guidanceAreas.map((area) => (
            <button key={area.name} onClick={() => onExplore(area.name)}>
              <span>{area.situation}</span>
              <b>
                {area.name}
                <ArrowUpRight size={16} />
              </b>
            </button>
          ))}
        </div>
      </section>
      <section className="why-section">
        <div className="shell">
          <div className="center-heading">
            <p className="eyebrow">WHY {brand.toUpperCase()}</p>
            <h2>Professional guidance should be easier to access.</h2>
          </div>
          <div className="why-grid">
            {[
              [
                "Relevant Experts",
                "See professionals based on the area where you actually need help.",
              ],
              ["One-to-One", "Your question gets discussed in the context of your situation."],
              [
                "Flexible Consultation",
                "Choose an available session and review consultation details on the expert’s profile.",
              ],
              ["Upfront Pricing", "See consultation charges before you begin."],
              [
                "Profile Transparency",
                "Review experience, expertise and user feedback before selecting.",
              ],
              ["Multiple Specialisations", "Find different types of professionals in one place."],
            ].map(([title, copy]) => (
              <article key={title}>
                <span>
                  <Check size={17} />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="shell perspective-section">
        <p className="eyebrow">FOR PEOPLE WHO DON’T WANT TO GUESS.</p>
        <h2>A fresh perspective can change your next step.</h2>
        <p>
          Maybe you’re making a small decision. Maybe it’s a decision that can affect your next five
          years. Either way, an experienced person can offer a perspective you didn’t have before.
        </p>
        <button className="text-link" onClick={() => onExplore("All experts")}>
          Connect With an Expert →
        </button>
      </section>
      <section className="shell expert-invite">
        <div>
          <div>
            <span className="eyebrow">FOR PROFESSIONALS</span>
            <h2>Your Experience Has Value.</h2>
            <p>
              Offer paid one-to-one consultations in finance, business, career, professional skills,
              digital work or legal guidance.
            </p>
            <p>
              Create your profile. Define your expertise. Set your availability. Build your
              professional reputation.
            </p>
          </div>
          <Link className="action-button dark" href="/register?role=expert">
            Apply as an Expert
            <ArrowUpRight size={18} />
          </Link>
        </div>
      </section>
      <section className="shell guidance-final">
        <p className="eyebrow">{brand.toUpperCase()}</p>
        <h2>
          One Question Can Lead
          <br />
          to a Better Decision.
        </h2>
        <p>
          You already know what’s on your mind.
          <br />
          Now find the right person to discuss it with.
        </p>
        <button className="action-button" onClick={() => onExplore("All experts")}>
          Find an Expert
          <ArrowRight size={17} />
        </button>
        <p className="guidance-signoff">Professional guidance for real-life decisions.</p>
        <div className="guidance-footer-areas">
          {guidanceAreas.map((area) => (
            <button key={area.name} onClick={() => onExplore(area.name)}>
              {area.name}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

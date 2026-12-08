"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  Clock3,
  Heart,
  LayoutGrid,
  MessageCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  UsersRound,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExpertCard } from "./expert-card";
import { Header } from "./header";
import { Expert, Workshop, Settings, User, money, dateTime, dateDay, dateMonth } from "@/lib/domain";
import { api } from "@/lib/client";
import { guidanceAreas, matchesGuidanceArea } from "@/lib/guidance";
import { GuidanceAreas, GuidanceStory, guidanceIcons } from "./guidance-sections";
export function Marketplace({
  experts,
  workshops,
  settings,
  user,
  savedIds,
}: {
  experts: Expert[];
  workshops: Workshop[];
  settings: Settings;
  user: User | null;
  savedIds: string[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("All experts"),
    [saved, setSaved] = useState(savedIds),
    [savedOnly, setSavedOnly] = useState(false),
    [sort, setSort] = useState("recommended"),
    [visibleCount, setVisibleCount] = useState(8),
    [maxPrice, setMaxPrice] = useState("all"),
    [language, setLanguage] = useState("all"),
    [filtersOpen, setFiltersOpen] = useState(false),
    [info, setInfo] = useState<string | null>(null),
    [error, setError] = useState("");
  const filtered = useMemo(
    () =>
      experts
        .filter(
          (e) =>
            (savedOnly || matchesGuidanceArea(e, category)) &&
            (!savedOnly || saved.includes(e.id)) &&
            (maxPrice === "all" ||
              (e.services.find((s) => s.duration === 30)?.price ?? e.price) <= Number(maxPrice)) &&
            (language === "all" || e.languages.includes(language)) &&
            (!search ||
              `${e.name} ${e.headline} ${e.category} ${e.skills.join(" ")}`
                .toLowerCase()
                .includes(search.toLowerCase().trim())),
        )
        .sort((a, b) =>
          sort === "price" ? a.price - b.price : sort === "rating" ? b.rating - a.rating : 0,
        ),
    [experts, category, savedOnly, saved, maxPrice, language, search, sort],
  );
  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  const reset = () => {
    setSearch("");
    setCategory("All experts");
    setMaxPrice("all");
    setLanguage("all");
    setSavedOnly(false);
    setVisibleCount(8);
  };
  const exploreArea = (name: string) => {
    reset();
    setCategory(name);
    scrollTo("experts");
  };
  const goSaved = () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setSavedOnly(true);
    setCategory("All experts");
    setSearch("");
    scrollTo("experts");
  };
  async function save(e: Expert) {
    if (!user) {
      router.push("/login");
      return;
    }
    try {
      const v = !saved.includes(e.id);
      await api("favourites", { expertId: e.id, saved: v });
      setSaved((s) => (v ? [...s, e.id] : s.filter((id) => id !== e.id)));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <main id="top">
      <a href="#experts" className="skip-link">
        Skip to experts
      </a>
      <Header brand={settings.brand} user={user} />
      <section className="discovery-head guidance-hero shell">
        <h1>
          The Right Guidance,
          <br />
          <span>Right When You Need It.</span>
        </h1>
        <p className="guidance-hero-lead">
          Important decisions shouldn’t depend on random opinions.
        </p>
        <p className="guidance-hero-description">
          Connect one-to-one with experienced professionals across Finance, Business, Career,
          Skills, Online Earning and Legal.
        </p>
        <form
          className="search-bar"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            scrollTo("experts");
          }}
        >
          <Search className="search-leading-icon" size={21} />
          <input
            className="direct-search-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search experts, skills or topics"
            aria-label="Search experts by name or skill"
          />
          <Button type="submit" className="search-button">
            Find an Expert
          </Button>
        </form>
        <p className="guidance-hero-prompt">
          Ask what matters. Discuss your situation. Get professional perspective.
        </p>
        <div className="guidance-hero-trust">
          <span>
            <MessageCircle size={16} />
            One-to-one consultations
          </span>
          <span>
            <ShieldCheck size={16} />
            Reviewed profiles
          </span>
          <span>
            <BadgeCheck size={16} />
            Upfront pricing
          </span>
        </div>
      </section>
      <div className="category-bar">
        <div className="shell category-inner">
          <nav className="category-nav" aria-label="Expert categories">
            {["All experts", ...guidanceAreas.map((area) => area.name)].map((name) => {
              const Icon = name === "All experts" ? LayoutGrid : guidanceIcons[name] || Search;
              return (
                <button
                  key={name}
                  className={`category-item ${category === name && !savedOnly ? "active" : ""}`}
                  onClick={() => {
                    exploreArea(name);
                  }}
                  aria-pressed={category === name && !savedOnly}
                >
                  <Icon size={25} />
                  <span>{name}</span>
                </button>
              );
            })}
          </nav>
          <Button variant="outline" className="filter-button" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={16} />
            Filters
          </Button>
        </div>
      </div>
      <section id="experts" className="shell experts-section">
        <div className="section-heading">
          <div>
            <div className="heading-with-arrow">
              <h2>
                {savedOnly
                  ? "Your saved experts"
                  : category !== "All experts"
                    ? `${category} experts`
                    : "Choose the person before you choose the advice."}
              </h2>
              <ArrowUpRight size={23} />
            </div>
            <p>Compare experience, expertise and fees. Find the right fit for your question.</p>
          </div>
          <div className="results-tools">
            <span className="results-count">{filtered.length} experts</span>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="sort-select" aria-label="Sort experts">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recommended">Recommended</SelectItem>
                <SelectItem value="rating">Top rated</SelectItem>
                <SelectItem value="price">Price: low to high</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {filtered.length ? (
          <div className="experts-grid">
            {filtered.slice(0, visibleCount).map((e) => (
              <ExpertCard
                key={e.id}
                expert={e}
                saved={saved.includes(e.id)}
                onSave={() => save(e)}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Search size={32} />
            <h3>
              {category !== "All experts" && !search
                ? "No matching experts listed yet."
                : "A fresh search might help."}
            </h3>
            <p>Explore another area or adjust your filters.</p>
            <Button variant="outline" className="pill-button" onClick={reset}>
              Clear filters
            </Button>
          </div>
        )}
        {filtered.length > visibleCount && (
          <div className="guidance-center-action">
            <button className="outline-action" onClick={() => setVisibleCount(filtered.length)}>
              Show all {filtered.length} experts{" "}
              <ArrowRight size={15} style={{ display: "inline", marginLeft: 8 }} />
            </button>
          </div>
        )}
        <div className="trust-strip">
          <span>
            <BadgeCheck />
            Thoughtfully selected experts
          </span>
          <span>
            <Video />
            Personal, one-to-one sessions
          </span>
          <span>
            <Clock3 />
            Time that works for you
          </span>
        </div>
      </section>
      <GuidanceAreas onExplore={exploreArea} />
      <section id="workshops" className="workshops-section">
        <div className="shell">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A LITTLE MORE TOGETHER</p>
              <h2>Big ideas. Small groups.</h2>
              <p>Make room for a new perspective in a live workshop.</p>
            </div>
            <span className="section-caption">
              <UsersRound size={18} />
              Learn with others
            </span>
          </div>
          <div className="workshop-grid">
            {workshops.map((w, i) => (
              <article className="workshop-card" key={w.id}>
                <Link
                  href={`/workshops/${w.slug}`}
                  className={`workshop-cover ${["peach", "lilac", "blue"][i % 3]}`}
                >
                  <div className="workshop-cover-top">
                    <span>LIVE WORKSHOP</span>
                    <span className="date-chip">
                      <b>{dateDay(w.start_at)}</b>
                      {dateMonth(w.start_at)}
                    </span>
                  </div>
                  <h3>{w.title}</h3>
                  <div className="workshop-cover-bottom">
                    <span>
                      <Video size={15} />
                      {w.capacity - w.booked} seats available
                    </span>
                    <span className="workshop-arrow">
                      <ArrowUpRight size={20} />
                    </span>
                  </div>
                </Link>
                <div className="workshop-details">
                  <div>
                    <h3>{w.title}</h3>
                    <p>
                      With {w.expert_name} · {dateTime(w.start_at)}
                    </p>
                  </div>
                  <span className="workshop-price">
                    {money(w.price)}
                    <small>/ seat</small>
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <GuidanceStory onExplore={exploreArea} brand={settings.brand} />
      <footer className="site-footer">
        <div className="shell">
          <div className="footer-top">
            <Link href="/" className="wordmark">
              <MessageCircle className="brand-mark" size={26} />
              {settings.brand}
            </Link>
            <nav>
              <a href="#how">How it works</a>
              <Link href="/dashboard">Help centre</Link>
              <button onClick={() => setInfo("Privacy")}>Privacy</button>
            </nav>
          </div>
          <div className="footer-bottom">
            <span>
              © {new Date().getFullYear()} {settings.brand}
            </span>
            <span>Local development · Demo profiles</span>
            <span>India · English · INR ₹</span>
          </div>
        </div>
      </footer>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          onClick={() => {
            reset();
            scrollTo("top");
          }}
        >
          <Search />
          Explore
        </button>
        <button onClick={goSaved}>
          <Heart />
          Saved
        </button>
        <Link href="/dashboard/customer">
          <CalendarDays />
          Bookings
        </Link>
        <Link href="/dashboard">
          <UserRound />
          Profile
        </Link>
      </nav>
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="utility-dialog">
          <DialogTitle>Find your kind of expert.</DialogTitle>
          <DialogDescription>A few preferences to narrow things down.</DialogDescription>
          <label className="filter-field">
            Price for 30 minutes
            <Select value={maxPrice} onValueChange={setMaxPrice}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any price</SelectItem>
                <SelectItem value="75000">Up to ₹750</SelectItem>
                <SelectItem value="90000">Up to ₹900</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="filter-field">
            Language
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any language</SelectItem>
                {["English", "Hindi", "Tamil", "Punjabi"].map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="utility-actions">
            <Button variant="ghost" className="pill-button" onClick={reset}>
              Clear all
            </Button>
            <Button className="pill-button dark-button" onClick={() => setFiltersOpen(false)}>
              Show {filtered.length} experts
              <ArrowRight size={16} />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!info} onOpenChange={() => setInfo(null)}>
        <DialogContent className="utility-dialog">
          <DialogTitle>Privacy</DialogTitle>
          <DialogDescription>
            Your account, bookings and saved experts are stored in this local platform database.
            Passwords are hashed and sign-in uses an HTTP-only cookie. Demo profile photos and fonts
            load from external providers. Contact {settings.support_email} for account help.
          </DialogDescription>
        </DialogContent>
      </Dialog>
    </main>
  );
}

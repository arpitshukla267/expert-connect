"use client";
import { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Heart,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Settings2,
  ShieldCheck,
  UserRound,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { Dashboard, User, Expert, money, dateTime, dateDay, dateMonth } from "@/lib/domain";
import { api } from "@/lib/client";
import { ExpertCard } from "./expert-card";
type Field = {
  name: string;
  label: string;
  value?: string | number;
  type?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
};
function Form({
  fields,
  onSave,
  label = "Save changes",
  children,
}: {
  fields: Field[];
  onSave: (v: Record<string, string>) => Promise<void>;
  label?: string;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  return (
    <form
      className="stack-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        setMessage("");
        const v = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<
          string,
          string
        >;
        try {
          await onSave(v);
          setMessage("Saved successfully.");
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          {f.options ? (
            <select name={f.name} defaultValue={f.value} required={f.required ?? true}>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : f.type === "textarea" ? (
            <textarea name={f.name} defaultValue={f.value} required={f.required ?? true} rows={4} />
          ) : (
            <input
              name={f.name}
              type={f.type || "text"}
              defaultValue={f.value}
              required={f.required ?? true}
              min={f.min}
              max={f.max}
              step={f.step}
            />
          )}
          {f.hint && <small>{f.hint}</small>}
        </label>
      ))}
      {children}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success-note" role="status">
          {message}
        </p>
      )}
      <button className="action-button" disabled={busy}>
        {busy ? "Saving…" : label}
        <Check size={16} />
      </button>
    </form>
  );
}
const list = (value: string) =>
  value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const human = (s: string) => s.toLowerCase().replaceAll("_", " ");
export function DashboardView({ user }: { user: User }) {
  const [data, setData] = useState<Dashboard | null>(null),
    [tab, setTab] = useState("Overview"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    setData(await api<Dashboard>("dashboard"));
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, []);
  async function mutate(path: string, body: unknown) {
    await api(path, body);
    await refresh();
  }
  async function action(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await mutate(path, body);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const admin = user.role === "ADMIN",
    expert = user.role === "EXPERT",
    role = admin ? "Platform admin" : expert ? "Consultant" : "Customer";
  const nav = [
    ["Overview", LayoutDashboard],
    ["Bookings", CalendarDays],
    ...(admin
      ? [
          ["Consultants", UsersRound],
          ["Users", UserRound],
          ["Hosts", ShieldCheck],
          ["Categories", Settings2],
          ["Finance", WalletCards],
          ["Settings", Settings2],
          ["Reviews", ShieldCheck],
          ["Integrations", ShieldCheck],
        ]
      : expert
        ? [
            ["My profile", UserRound],
            ["Sessions", Clock3],
            ["Availability", CalendarDays],
            ["Earnings", WalletCards],
          ]
        : [["Saved experts", Heart]]),
    ...(admin || expert ? [["Workshops", UsersRound]] : []),
    ["Account", UserRound],
    ["Support", MessageCircle],
  ] as [string, typeof UserRound][];
  if (!data)
    return (
      <main className="shell detail-page">
        <p role="status">{error || "Opening your space…"}</p>
      </main>
    );
  const e = data.expert,
    upcoming = data.bookings.filter(
      (b) => ["CONFIRMED", "RESCHEDULED"].includes(b.status) && b.start_at > Date.now() / 1000,
    );
  function bookings() {
    return data!.bookings.length ? (
      <div className="record-list">
        {data!.bookings.map((b) => (
          <Link className="booking-row" href={`/bookings/${b.id}`} key={b.id}>
            <div className="date-tile">
              <b>{dateDay(b.start_at)}</b>
              <span>
                {dateMonth(b.start_at)}
              </span>
            </div>
            <div>
              <h3>{expert ? b.customer_name : b.expert_name}</h3>
              <p>
                {b.service_title} · {dateTime(b.start_at)}
              </p>
              <span className="status-tag">
                {human(b.status)}
                {b.payment_mode === "TEST" ? " · test" : ""}
              </span>
            </div>
            <div className="row-end">
              <b>{money(b.total)}</b>
              <ChevronRight size={18} />
            </div>
          </Link>
        ))}
      </div>
    ) : (
      <div className="empty-state">
        <CalendarDays />
        <h3>Your next conversation is waiting.</h3>
        <p>Your bookings will appear here.</p>
        <Link className="action-button dark" href="/">
          Explore experts
        </Link>
      </div>
    );
  }
  return (
    <main className="shell dashboard-layout">
      <aside className="dashboard-sidebar">
        <div className="account-card">
          <span className="avatar-circle">
            {user.name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </span>
          <h2>{user.name}</h2>
          <p>{role}</p>
        </div>
        <nav aria-label="Dashboard">
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              onClick={() => {
                setTab(label);
                setError("");
              }}
              className={tab === label ? "active" : ""}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <button
          className="logout-button"
          onClick={async () => {
            await api("auth/logout", {});
            window.location.assign("/");
          }}
        >
          <LogOut size={17} />
          Sign out
        </button>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-heading">
          <div>
            <p className="eyebrow">YOUR SPACE · {role.toUpperCase()}</p>
            <h1>{tab === "Overview" ? `Hello, ${data.user.name.split(" ")[0]}.` : tab}</h1>
            <p>
              {tab === "Overview"
                ? "A little clarity for the days ahead."
                : "Everything you need, thoughtfully in one place."}
            </p>
          </div>
          <Link href="/" className="circle-button" aria-label="Explore marketplace">
            <ArrowUpRight size={21} />
          </Link>
        </header>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {tab === "Overview" && (
          <>
            <div className="stat-grid">
              <article>
                <span>Upcoming sessions</span>
                <strong>{upcoming.length}</strong>
                <CalendarDays />
              </article>
              <article>
                <span>
                  {admin ? "Consultants" : expert ? "Completed sessions" : "Saved experts"}
                </span>
                <strong>
                  {admin
                    ? data.experts.length
                    : expert
                      ? data.bookings.filter((b) => b.status === "COMPLETED").length
                      : data.saved.length}
                </strong>
                <UsersRound />
              </article>
              <article>
                <span>
                  {admin
                    ? "Registered accounts"
                    : expert
                      ? "Available live earnings"
                      : "Total bookings"}
                </span>
                <strong>
                  {admin
                    ? data.users.length
                    : expert
                      ? money(
                          data.ledger
                            .filter((l) => l.mode === "LIVE" && l.status === "AVAILABLE")
                            .reduce((s, l) => s + l.net, 0),
                        )
                      : data.bookings.length}
                </strong>
                <WalletCards />
              </article>
            </div>
            {e && (
              <div className="soft-banner">
                <Badge status={e.status} />
                <p>
                  {e.approval_note || "Keep your profile, sessions and availability up to date."}
                </p>
                <button className="text-link" onClick={() => setTab("My profile")}>
                  Manage profile →
                </button>
              </div>
            )}
            <div className="panel">
              <div className="panel-heading">
                <h2>Your sessions</h2>
                <button className="text-link" onClick={() => setTab("Bookings")}>
                  View all
                </button>
              </div>
              {bookings()}
            </div>
            <div className="panel">
              <div className="panel-heading">
                <h2>Updates</h2>
                <button className="text-link" onClick={() => action("notifications/read", {})}>
                  Mark all read
                </button>
              </div>
              {data.notifications.length ? (
                data.notifications.map((n) => (
                  <div key={n.id} className={`notification-row ${n.read ? "" : "unread"}`}>
                    <b>{n.title}</b>
                    <p>{n.body}</p>
                    <small>{dateTime(n.created_at)}</small>
                  </div>
                ))
              ) : (
                <p className="empty-inline">You’re all caught up.</p>
              )}
            </div>
            {!!data.passes.length && (
              <div className="panel">
                <h2>Your workshop seats</h2>
                {data.passes.map((p) => (
                  <div className="record-row" key={p.id}>
                    <div>
                      <b>{p.title}</b>
                      <p>
                        {dateTime(p.start_at)} · {human(p.status)} · {p.mode.toLowerCase()}
                      </p>
                    </div>
                    <span>{money(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {tab === "Bookings" && <div className="panel">{bookings()}</div>}
        {tab === "Saved experts" && (
          <div className="experts-grid saved-grid">
            {data.saved.length ? (
              data.saved.map((e) => (
                <ExpertCard
                  key={e.id}
                  expert={e}
                  saved
                  onSave={() => action("favourites", { expertId: e.id, saved: false })}
                />
              ))
            ) : (
              <p className="empty-inline">Tap the heart on an expert to keep them here.</p>
            )}
          </div>
        )}
        {tab === "Account" && (
          <div className="panel narrow-panel">
            <h2>Your details</h2>
            <p className="muted small">
              {data.user.email} · {role}
            </p>
            <Form
              key={data.user.name}
              fields={[
                { name: "name", label: "Full name", value: data.user.name },
                { name: "phone", label: "Phone", value: data.user.phone, required: false },
                { name: "city", label: "City", value: data.user.city, required: false },
              ]}
              onSave={(v) => mutate("profile", v)}
            />
          </div>
        )}
        {tab === "My profile" && e && (
          <div className="panel">
            <div className="panel-heading">
              <h2>Your consultant profile</h2>
              <Badge status={e.status} />
            </div>
            <p className="muted small">
              Profile edits go through admin review before appearing in the marketplace.
            </p>
            <Form
              fields={[
                { name: "headline", label: "What do you help people with?", value: e.headline },
                {
                  name: "category_id",
                  label: "Expertise",
                  value: e.category_id,
                  options: data.categories
                    .filter((c) => c.enabled)
                    .map((c) => ({ value: c.id, label: c.name })),
                },
                { name: "bio", label: "About you", type: "textarea", value: e.bio },
                {
                  name: "experience",
                  label: "Years of experience",
                  type: "number",
                  value: e.experience,
                  min: 0,
                  max: 70,
                },
                {
                  name: "skills",
                  label: "Skills, separated by commas",
                  value: e.skills.join(", "),
                },
                {
                  name: "languages",
                  label: "Languages, separated by commas",
                  value: e.languages.join(", "),
                },
                { name: "education", label: "Education", value: e.education, required: false },
                {
                  name: "companies",
                  label: "Work experience",
                  value: e.companies,
                  required: false,
                },
                {
                  name: "certifications",
                  label: "Certifications",
                  value: e.certifications,
                  required: false,
                },
                {
                  name: "photo",
                  label: "Profile photo URL (https)",
                  value: e.photo,
                  type: "url",
                  required: false,
                },
                {
                  name: "portfolio",
                  label: "Portfolio URL (https)",
                  value: e.portfolio,
                  type: "url",
                  required: false,
                },
                {
                  name: "timezone",
                  label: "Timezone",
                  value: e.timezone,
                  hint: "For example Asia/Kolkata, Europe/London or America/New_York",
                },
              ]}
              onSave={(v) =>
                mutate("expert/profile", {
                  ...v,
                  experience: Number(v.experience),
                  skills: list(v.skills),
                  languages: list(v.languages),
                })
              }
            />
            <div className="utility-actions">
              <span className="muted small">
                Add your sessions and availability before submitting.
              </span>
              <button
                className="action-button dark"
                disabled={busy}
                onClick={() => action("expert/submit", {})}
              >
                Submit for approval
              </button>
            </div>
            {e.status === "APPROVED" && (
              <Link href={`/expert/${e.slug}`} className="text-link">
                View public profile ↗
              </Link>
            )}
          </div>
        )}
        {tab === "Sessions" && e && (
          <>
            <div className="panel">
              <h2>Your consultation options</h2>
              {e.services.map((s) => (
                <details className="editable-record" key={s.id}>
                  <summary>
                    {s.title} · {s.duration} min <b>{money(s.price)}</b>
                  </summary>
                  <Form
                    fields={serviceFields(s)}
                    onSave={(v) =>
                      mutate("expert/services", {
                        id: s.id,
                        title: v.title,
                        duration: +v.duration,
                        price: Math.round(+v.price * 100),
                      })
                    }
                  />
                  <button
                    className="text-link danger-link"
                    disabled={busy}
                    onClick={() => action("expert/service/remove", { id: s.id })}
                  >
                    Remove this session option
                  </button>
                </details>
              ))}
            </div>
            <div className="panel">
              <h2>Add a session</h2>
              <Form
                fields={serviceFields()}
                label="Add session"
                onSave={(v) =>
                  mutate("expert/services", {
                    title: v.title,
                    duration: +v.duration,
                    price: Math.round(+v.price * 100),
                  })
                }
              />
            </div>
          </>
        )}
        {tab === "Availability" && e && (
          <>
            <div className="panel">
              <h2>Weekly availability</h2>
              <p className="muted small">
                Times follow {e.timezone}. Existing bookings stay in place when you change your
                hours.
              </p>
              <AvailabilityEditor
                key={JSON.stringify(e.availability)}
                expert={e}
                save={(v) => mutate("expert/availability", v)}
              />
            </div>
            <div className="panel">
              <h2>Days off</h2>
              <Form
                fields={[
                  { name: "date", label: "Block a date", type: "date" },
                  { name: "reason", label: "Reason (optional)", required: false },
                ]}
                label="Add day off"
                onSave={(v) => mutate("expert/blocked", v)}
              />
              {data.blocked.map((b) => (
                <div className="record-row" key={b.id}>
                  <span>
                    {b.date} · {b.reason}
                  </span>
                  <button
                    className="text-link"
                    onClick={() => action("expert/blocked", { date: b.date, remove: true })}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {(tab === "Earnings" || tab === "Finance") && (
          <>
            <div className="soft-banner">
              <p>
                Test bookings are shown separately and never included in live payouts. Payout
                records track transfers made outside this platform.
              </p>
            </div>
            <div className="panel">
              <h2>Session earnings</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Consultant</th>
                      <th>Gross</th>
                      <th>Commission</th>
                      <th>Net</th>
                      <th>Status</th>
                      <th>Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ledger.map((l) => (
                      <tr key={l.id}>
                        <td>{l.expert_name}</td>
                        <td>{money(l.gross)}</td>
                        <td>{money(l.commission)}</td>
                        <td>{money(l.net)}</td>
                        <td>{human(l.status)}</td>
                        <td>{l.mode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.ledger.length && (
                <p className="empty-inline">Earnings appear after a paid booking.</p>
              )}
            </div>
            {admin && (
              <div className="panel">
                <h2>Record an external payout</h2>
                <p className="muted small">
                  Enter a reference only after completing the transfer. This action does not send
                  money.
                </p>
                <Form
                  fields={[
                    {
                      name: "expertId",
                      label: "Consultant",
                      options: data.experts.map((e) => ({ value: e.id, label: e.name })),
                    },
                    { name: "reference", label: "Bank transfer reference" },
                  ]}
                  label="Record completed transfer"
                  onSave={(v) => mutate("admin/payout", v)}
                />
              </div>
            )}
            <div className="panel">
              <h2>Payout history</h2>
              {data.payouts.length ? (
                data.payouts.map((p) => (
                  <div className="record-row" key={p.id}>
                    <div>
                      <b>
                        {p.expert_name} · {money(p.amount)}
                      </b>
                      <p>
                        {p.reference} · {human(p.status)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-inline">No payouts recorded.</p>
              )}
            </div>
          </>
        )}
        {tab === "Consultants" && (
          <div className="panel">
            <h2>Consultant applications</h2>
            {data.experts.map((e) => (
              <details key={e.id} className="editable-record">
                <summary>
                  <span>
                    {e.name}
                    <small>{e.headline}</small>
                  </span>
                  <Badge status={e.status} />
                </summary>
                <p className="long-copy">{e.bio}</p>
                <p className="muted small">
                  {e.experience} years · {e.category} · {e.languages.join(", ")}
                </p>
                <p className="muted small">
                  {e.education} · {e.companies} · {e.certifications}
                </p>
                <p className="muted small">
                  {e.services.length} sessions · {e.availability.length} weekly availability ranges
                </p>
                <Form
                  fields={[
                    {
                      name: "status",
                      label: "Decision",
                      value: e.status === "APPROVED" ? "APPROVED" : "REJECTED",
                      options: ["APPROVED", "REJECTED", "SUSPENDED"].map((s) => ({
                        value: s,
                        label: human(s),
                      })),
                    },
                    {
                      name: "note",
                      label: "Note to consultant",
                      type: "textarea",
                      value: e.approval_note,
                      required: false,
                    },
                    {
                      name: "commission",
                      label: "Commission override (%)",
                      type: "number",
                      value: e.commission_bps === null ? "" : e.commission_bps / 100,
                      min: 0,
                      max: 100,
                      step: 0.01,
                      required: false,
                      hint: "Leave empty to use the platform rate.",
                    },
                  ]}
                  onSave={(v) =>
                    mutate("admin/expert", {
                      id: e.id,
                      status: v.status,
                      note: v.note,
                      commission_bps: v.commission === "" ? null : Math.round(+v.commission * 100),
                    })
                  }
                />
              </details>
            ))}
          </div>
        )}
        {tab === "Users" && (
          <div className="panel">
            <h2>Platform accounts</h2>
            {data.users.map((u) => (
              <div className="record-row" key={u.id}>
                <div>
                  <b>{u.name}</b>
                  <p>
                    {u.email} · {human(u.role)}
                  </p>
                </div>
                {u.role !== "ADMIN" && (
                  <button
                    className="outline-action"
                    disabled={busy}
                    onClick={() =>
                      action("admin/user", {
                        id: u.id,
                        disabled: !(u as User & { disabled: number }).disabled,
                      })
                    }
                  >
                    {(u as User & { disabled: number }).disabled ? "Enable" : "Disable"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === "Hosts" && (
          <>
            <div className="panel">
              <h2>Host & Moderator accounts</h2>
              <p className="muted" style={{ marginBottom: "1rem" }}>
                Hosts monitor live consultation sessions on Google Meet to ensure community guidelines are respected.
              </p>
              {data.hosts && data.hosts.length > 0 ? (
                data.hosts.map((h) => (
                  <details className="editable-record" key={h.id}>
                    <summary>
                      {h.name}
                      <Badge status={h.disabled ? "DISABLED" : "ACTIVE"} />
                    </summary>
                    <div style={{ margin: "0.5rem 0 1rem 0", fontSize: "0.875rem", color: "var(--muted)" }}>
                      <p><b>Login Email:</b> {h.email}</p>
                      {h.contact_email && <p><b>Profile / Contact:</b> {h.contact_email}</p>}
                      {h.phone && <p><b>Phone:</b> {h.phone}</p>}
                    </div>
                    <Form
                      fields={[
                        { name: "name", label: "Full name", value: h.name, required: true },
                        { name: "phone", label: "Phone number", value: h.phone || "" },
                        { name: "contactEmail", label: "Profile / Contact email", type: "email", value: h.contact_email || "" },
                        {
                          name: "disabled",
                          label: "Account status",
                          value: h.disabled ? "1" : "0",
                          options: [
                            { value: "0", label: "Active (Can host & moderate sessions)" },
                            { value: "1", label: "Disabled (Blocked from logging in)" },
                          ],
                        },
                      ]}
                      onSave={(v) =>
                        mutate("admin/host/update", {
                          id: h.id,
                          name: v.name,
                          phone: v.phone,
                          contactEmail: v.contactEmail,
                          disabled: v.disabled === "1",
                        })
                      }
                    />
                  </details>
                ))
              ) : (
                <p className="muted">No Host accounts registered yet. Use the form below to create one.</p>
              )}
            </div>
            <div className="panel">
              <h2>Create new Host account</h2>
              <p className="muted" style={{ marginBottom: "1rem" }}>
                The Host will use the Host Login Email and Password on the public login page with Email OTP verification.
              </p>
              <Form
                fields={[
                  { name: "name", label: "Full name", required: true },
                  { name: "phone", label: "Phone number" },
                  { name: "contactEmail", label: "Profile / Contact email", type: "email" },
                  { name: "email", label: "Host login email", type: "email", required: true, hint: "Dedicated email used on the public login page." },
                  { name: "password", label: "Password", type: "password", required: true, hint: "At least 12 characters." },
                ]}
                label="Create Host account"
                onSave={(v) => mutate("admin/host/create", v)}
              />
            </div>
          </>
        )}
        {tab === "Categories" && (
          <>
            <div className="panel">
              <h2>Expertise categories</h2>
              {data.categories.map((c) => (
                <details className="editable-record" key={c.id}>
                  <summary>
                    {c.name}
                    <Badge status={c.enabled ? "ACTIVE" : "HIDDEN"} />
                  </summary>
                  <Form
                    fields={[
                      { name: "name", label: "Name", value: c.name },
                      {
                        name: "enabled",
                        label: "Visibility",
                        value: String(c.enabled),
                        options: [
                          { value: "1", label: "Visible" },
                          { value: "0", label: "Hidden" },
                        ],
                      },
                    ]}
                    onSave={(v) =>
                      mutate("admin/category", {
                        id: c.id,
                        name: v.name,
                        enabled: v.enabled === "1",
                      })
                    }
                  />
                </details>
              ))}
            </div>
            <div className="panel">
              <h2>Add a category</h2>
              <Form
                fields={[{ name: "name", label: "Category name" }]}
                label="Add category"
                onSave={(v) => mutate("admin/category", v)}
              />
            </div>
          </>
        )}
        {tab === "Settings" && (
          <div className="panel">
            <h2>Brand, fees & booking policies</h2>
            <Form
              fields={[
                { name: "brand", label: "Brand name", value: data.settings.brand },
                {
                  name: "support_email",
                  label: "Support email",
                  type: "email",
                  value: data.settings.support_email,
                },
                ...(["commission_bps", "fee_bps", "tax_bps"] as const).map((k) => ({
                  name: k,
                  label: {
                    commission_bps: "Commission (%)",
                    fee_bps: "Platform fee (%)",
                    tax_bps: "Tax (%)",
                  }[k],
                  type: "number",
                  value: data.settings[k] / 100,
                  min: 0,
                  max: k === "commission_bps" ? 100 : 50,
                  step: 0.01,
                })),
                ...(
                  [
                    "reschedule_hours",
                    "full_refund_hours",
                    "partial_refund_hours",
                    "partial_refund_percent",
                  ] as const
                ).map((k) => ({
                  name: k,
                  label: {
                    reschedule_hours: "Reschedule cutoff (hours)",
                    full_refund_hours: "Full refund cutoff (hours)",
                    partial_refund_hours: "Partial refund cutoff (hours)",
                    partial_refund_percent: "Partial refund (%)",
                  }[k],
                  type: "number",
                  value: data.settings[k],
                  min: 0,
                  max: k === "partial_refund_percent" ? 100 : 720,
                })),
              ]}
              onSave={(v) =>
                mutate("admin/settings", {
                  ...v,
                  commission_bps: Math.round(+v.commission_bps * 100),
                  fee_bps: Math.round(+v.fee_bps * 100),
                  tax_bps: Math.round(+v.tax_bps * 100),
                  reschedule_hours: +v.reschedule_hours,
                  full_refund_hours: +v.full_refund_hours,
                  partial_refund_hours: +v.partial_refund_hours,
                  partial_refund_percent: +v.partial_refund_percent,
                })
              }
            />
          </div>
        )}
        {tab === "Reviews" && (
          <div className="panel">
            <h2>Session reviews</h2>
            {data.reviews.length ? (
              data.reviews.map((r) => (
                <div className="review-card" key={r.id}>
                  <div>
                    <b>
                      {r.name} · {r.rating}/5
                    </b>
                    <button
                      className="text-link"
                      onClick={() => action("admin/review", { id: r.id, hidden: !r.hidden })}
                    >
                      {r.hidden ? "Restore" : "Hide"}
                    </button>
                  </div>
                  <p>{r.body}</p>
                </div>
              ))
            ) : (
              <p className="empty-inline">Reviews appear after completed sessions.</p>
            )}
          </div>
        )}
        {tab === "Integrations" && (
          <>
            <div className="panel">
              <h2>Connected services</h2>
              {Object.entries(data.integrations).map(([k, v]) => (
                <div className="record-row" key={k}>
                  <b>
                    {
                      (
                        {
                          testMode: "Local test checkout",
                          payments: "Razorpay payments",
                          calendar: "Google Calendar & Meet",
                          email: "Email delivery",
                        } as Record<string, string>
                      )[k]
                    }
                  </b>
                  <Badge status={v ? "CONFIGURED" : "NOT_CONFIGURED"} />
                </div>
              ))}
              <p className="quiet-note">
                Connection status checks server configuration. Live credentials still require a real
                end-to-end verification. Test payments do not create Google meetings or send emails.
              </p>
            </div>
            <div className="panel">
              <div className="panel-heading">
                <h2>Delivery jobs</h2>
                <button
                  className="outline-action"
                  disabled={busy}
                  onClick={() => action("admin/jobs/retry", {})}
                >
                  Retry pending jobs
                </button>
              </div>
              {data.jobs.length ? (
                data.jobs.map((j) => (
                  <div className="notification-row" key={j.id}>
                    <b>
                      {human(j.type)} · {human(j.status)}
                    </b>
                    {j.error && <p>{j.error}</p>}
                  </div>
                ))
              ) : (
                <p className="empty-inline">No outstanding jobs.</p>
              )}
            </div>
          </>
        )}
        {tab === "Workshops" && (
          <>
            <div className="panel">
              <h2>Your workshops</h2>
              {data.workshops.length ? (
                data.workshops.map((w) => (
                  <div className="record-row" key={w.id}>
                    <div>
                      <Link href={`/workshops/${w.slug}`}>
                        <b>{w.title} ↗</b>
                      </Link>
                      <p>
                        {dateTime(w.start_at)} · {w.booked}/{w.capacity} seats · {money(w.price)}
                      </p>
                    </div>
                    {admin && (
                      <button
                        className="text-link"
                        onClick={() =>
                          action("admin/workshop", { id: w.id, published: !w.published })
                        }
                      >
                        {w.published ? "Unpublish" : "Publish"}
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p className="empty-inline">Your workshops will appear here.</p>
              )}
            </div>
            {expert && (
              <div className="panel">
                <h2>Create a workshop</h2>
                <Form
                  fields={[
                    { name: "title", label: "Workshop title" },
                    { name: "description", label: "What will people learn?", type: "textarea" },
                    {
                      name: "start",
                      label: "Starts at (your device timezone)",
                      type: "datetime-local",
                    },
                    {
                      name: "duration",
                      label: "Duration in minutes",
                      type: "number",
                      value: 60,
                      min: 15,
                      max: 480,
                    },
                    {
                      name: "price",
                      label: "Price per seat (₹)",
                      type: "number",
                      value: 499,
                      min: 0,
                      step: 0.01,
                    },
                    {
                      name: "capacity",
                      label: "Number of seats",
                      type: "number",
                      value: 20,
                      min: 1,
                      max: 1000,
                    },
                  ]}
                  label="Create workshop"
                  onSave={(v) =>
                    mutate("expert/workshops", {
                      title: v.title,
                      description: v.description,
                      start_at: Math.floor(new Date(v.start).getTime() / 1000),
                      duration: +v.duration,
                      price: Math.round(+v.price * 100),
                      capacity: +v.capacity,
                    })
                  }
                />
              </div>
            )}
          </>
        )}
        {tab === "Support" && (
          <>
            <div className="panel">
              <h2>{admin ? "Support inbox" : "How can we help?"}</h2>
              {!admin && (
                <Form
                  fields={[
                    { name: "subject", label: "Subject" },
                    { name: "message", label: "Tell us what happened", type: "textarea" },
                  ]}
                  label="Send to support"
                  onSave={(v) => mutate("tickets", v)}
                />
              )}
            </div>
            {data.tickets.map((t) => (
              <div className="panel" key={t.id}>
                <div className="panel-heading">
                  <h2>{t.subject}</h2>
                  <Badge status={t.status} />
                </div>
                <p className="long-copy">{t.message}</p>
                {admin ? (
                  <Form
                    fields={[
                      {
                        name: "reply",
                        label: `Reply to ${t.name}`,
                        type: "textarea",
                        value: t.reply,
                      },
                      {
                        name: "status",
                        label: "Status",
                        value: t.status,
                        options: [
                          { value: "OPEN", label: "Open" },
                          { value: "RESOLVED", label: "Resolved" },
                        ],
                      },
                    ]}
                    onSave={(v) => mutate("admin/ticket", { id: t.id, ...v })}
                  />
                ) : (
                  t.reply && (
                    <div className="soft-banner">
                      <b>Support response</b>
                      <p>{t.reply}</p>
                    </div>
                  )
                )}
              </div>
            ))}
          </>
        )}
      </section>
    </main>
  );
}
function Badge({ status }: { status: string }) {
  return (
    <span
      className={`status-tag ${["APPROVED", "ACTIVE", "CONFIGURED", "COMPLETED"].includes(status) ? "positive" : ""}`}
    >
      {human(status)}
    </span>
  );
}
function serviceFields(s?: { title: string; duration: number; price: number }): Field[] {
  return [
    { name: "title", label: "Session title", value: s?.title || "One-to-one consultation" },
    {
      name: "duration",
      label: "Duration",
      value: String(s?.duration || 30),
      options: [15, 30, 45, 60].map((n) => ({ value: String(n), label: `${n} minutes` })),
    },
    {
      name: "price",
      label: "Session price (₹)",
      type: "number",
      value: s ? s.price / 100 : 899,
      min: 1,
      max: 100000,
      step: 0.01,
    },
  ];
}
function AvailabilityEditor({
  expert,
  save,
}: {
  expert: Expert;
  save: (v: unknown) => Promise<void>;
}) {
  const [ranges, setRanges] = useState(
    expert.availability.map((r) => ({
      weekday: r.weekday,
      start_minute: r.start_minute,
      end_minute: r.end_minute,
    })),
  );
  const time = (n: number) =>
    `${Math.floor(n / 60)
      .toString()
      .padStart(2, "0")}:${(n % 60).toString().padStart(2, "0")}`;
  const minute = (s: string) => {
    const [h, m] = s.split(":").map(Number);
    return h * 60 + m;
  };
  return (
    <Form fields={[]} onSave={() => save({ ranges })}>
      {ranges.map((r, i) => (
        <div key={i} className="availability-row">
          <select
            aria-label={`Day for range ${i + 1}`}
            value={r.weekday}
            onChange={(ev) =>
              setRanges((a) => a.map((v, j) => (j === i ? { ...v, weekday: +ev.target.value } : v)))
            }
          >
            {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(
              (d, i) => (
                <option value={i} key={d}>
                  {d}
                </option>
              ),
            )}
          </select>
          <input
            aria-label={`Start time for range ${i + 1}`}
            type="time"
            value={time(r.start_minute)}
            required
            onChange={(ev) =>
              setRanges((a) =>
                a.map((v, j) => (j === i ? { ...v, start_minute: minute(ev.target.value) } : v)),
              )
            }
          />
          <span>to</span>
          <input
            aria-label={`End time for range ${i + 1}`}
            type="time"
            value={time(r.end_minute)}
            required
            onChange={(ev) =>
              setRanges((a) =>
                a.map((v, j) => (j === i ? { ...v, end_minute: minute(ev.target.value) } : v)),
              )
            }
          />
          <button
            type="button"
            className="text-link"
            onClick={() => setRanges((a) => a.filter((_, j) => j !== i))}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="outline-action"
        onClick={() =>
          setRanges((a) => [...a, { weekday: 1, start_minute: 600, end_minute: 1080 }])
        }
      >
        Add time range
      </button>
    </Form>
  );
}

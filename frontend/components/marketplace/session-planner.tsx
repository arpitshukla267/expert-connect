"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Clock3, ShieldCheck } from "lucide-react";
import { Expert, Settings, User, Booking, money } from "@/lib/domain";
import { api } from "@/lib/client";
type Slot = { start: number; end: number; label: string };
export function SessionPlanner({
  expert,
  settings,
  user,
  reschedule,
  onRescheduled,
}: {
  expert: Expert;
  settings: Settings;
  user: User | null;
  reschedule?: Booking;
  onRescheduled?: () => void;
}) {
  const [serviceId, setService] = useState(
    reschedule?.service_id ||
      expert.services.find((s) => s.duration === 30)?.id ||
      expert.services[0]?.id ||
      "",
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: expert.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [date, setDate] = useState(today),
    [slots, setSlots] = useState<Slot[]>([]),
    [start, setStart] = useState(0),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  const service = expert.services.find((s) => s.id === serviceId);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setStart(0);
    setError("");
    api<Slot[]>(
      `slots?expert=${expert.id}&service=${serviceId}&date=${date}${reschedule ? `&exclude=${reschedule.id}` : ""}`,
    )
      .then((s) => {
        if (active) setSlots(s);
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setSlots([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, serviceId, expert.id, reschedule]);
  const fee = Math.round(((service?.price || 0) * settings.fee_bps) / 10000),
    tax = Math.round((((service?.price || 0) + fee) * settings.tax_bps) / 10000);
  async function book() {
    if (!user) {
      window.location.assign("/login");
      return;
    }
    if (!start) return;
    setBusy(true);
    setError("");
    try {
      if (reschedule) {
        await api(`bookings/${reschedule.id}/action`, { action: "reschedule", start });
        onRescheduled?.();
      } else {
        const b = await api<Booking>("bookings", { expertId: expert.id, serviceId, start, note });
        window.location.assign(`/bookings/${b.id}`);
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <section className="panel planner-panel">
      <span className="eyebrow">TIME WELL SPENT</span>
      <h2>{reschedule ? "Choose a new time" : "Let’s talk about your next step."}</h2>
      <p className="muted">A private session with {expert.name.split(" ")[0]}.</p>
      <fieldset className="session-options">
        <legend>Choose your session</legend>
        {expert.services
          .filter((s) => !reschedule || s.id === reschedule.service_id)
          .map((s) => (
            <label key={s.id} className={serviceId === s.id ? "selected" : ""}>
              <input
                type="radio"
                name="session"
                value={s.id}
                checked={serviceId === s.id}
                onChange={() => setService(s.id)}
              />
              <span>
                <b>{s.duration} minutes</b>
                <small>{s.title}</small>
              </span>
              <strong>{money(s.price)}</strong>
            </label>
          ))}
      </fieldset>
      <label className="planner-date">
        Choose a date
        <input
          type="date"
          value={date}
          min={today}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <p className="quiet-note">
        <Clock3 size={14} />
        Times in {expert.timezone.replace("_", " ")}
      </p>
      <div className="slot-options" role="group" aria-label="Available times">
        {loading ? (
          <p className="muted small">Finding available times…</p>
        ) : slots.length ? (
          slots.map((s) => (
            <button
              key={s.start}
              className={start === s.start ? "selected" : ""}
              onClick={() => setStart(s.start)}
              aria-pressed={start === s.start}
            >
              {s.label}
            </button>
          ))
        ) : (
          <p className="muted small">No open times on this date. Try another day.</p>
        )}
      </div>
      {!reschedule && (
        <label className="planner-date">
          What would you like to discuss?
          <textarea
            value={note}
            maxLength={2000}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A little context helps make your session better."
            rows={3}
          />
        </label>
      )}
      {!reschedule && service && (
        <div className="cost-list">
          <div>
            <span>Session</span>
            <span>{money(service.price)}</span>
          </div>
          <div>
            <span>Platform fee</span>
            <span>{money(fee)}</span>
          </div>
          <div>
            <span>Tax</span>
            <span>{money(tax)}</span>
          </div>
          <div className="total">
            <b>Total</b>
            <b>{money(service.price + fee + tax)}</b>
          </div>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="action-button full-width"
        disabled={busy || !start || !!(user && user.role !== "CUSTOMER" && !reschedule)}
        onClick={book}
      >
        {busy
          ? "Please wait…"
          : reschedule
            ? "Confirm new time"
            : user
              ? "Continue to booking"
              : "Sign in to book"}
        <ArrowRight size={17} />
      </button>
      {user && user.role !== "CUSTOMER" && !reschedule && (
        <p className="quiet-note">Use a customer account to book a consultation.</p>
      )}
      <p className="quiet-note">
        <ShieldCheck size={16} />
        Full refund up to {settings.full_refund_hours} hours before your session.{" "}
        {settings.partial_refund_percent}% up to {settings.partial_refund_hours} hours; no refund
        after that.
      </p>
    </section>
  );
}

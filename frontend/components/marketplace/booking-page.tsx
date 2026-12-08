"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Clock3, Video } from "lucide-react";
import { Booking, Expert, Settings, User, money, dateTime } from "@/lib/domain";
import { api } from "@/lib/client";
import { SessionPlanner } from "./session-planner";
type Detail = {
  booking: Booking;
  expert: Expert;
  settings: Settings;
  history: { status: string; detail: string; created_at: number }[];
  payment: { status: string; mode: string; refund_amount: number };
  integrations: { testMode: boolean; payments: boolean; calendar: boolean; email: boolean };
};
type GatewayOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  handler: (v: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  }) => void;
  modal: { ondismiss: () => void };
  prefill: { name: string; email: string };
};
declare global {
  interface Window {
    Razorpay?: new (options: GatewayOptions) => { open: () => void };
  }
}
export function BookingPage({ id, user }: { id: string; user: User }) {
  const [data, setData] = useState<Detail | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reschedule, setReschedule] = useState(false),
    [cancel, setCancel] = useState(false),
    [rating, setRating] = useState("5"),
    [review, setReview] = useState(""),
    [clock, setClock] = useState(Date.now());
  const refresh = async () => setData(await api<Detail>(`bookings/${id}`));
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const timer = setInterval(() => setClock(Date.now()), 10000);
    return () => clearInterval(timer);
  }, [id]);
  async function run(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, body);
      await refresh();
      setCancel(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pay() {
    if (!data) return;
    setBusy(true);
    setError("");
    try {
      const order = await api<{ keyId: string; orderId: string; amount: number; currency: string }>(
        "payments/order",
        { bookingId: id },
      );
      if (!window.Razorpay)
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Payment checkout could not load."));
          document.body.appendChild(script);
        });
      if (!window.Razorpay) throw new Error("Payment checkout could not load.");
      new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: data.settings.brand,
        description: data.booking.service_title,
        prefill: { name: user.name, email: user.email },
        handler: async (v) => {
          await run("payments/verify", { bookingId: id, ...v });
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  if (!data)
    return (
      <main className="shell detail-page">
        <p role="status">{error || "Opening your booking…"}</p>
      </main>
    );
  const b = data.booking,
    customer = user.id === b.customer_id,
    active = ["CONFIRMED", "RESCHEDULED"].includes(b.status),
    pending = b.status === "PENDING_PAYMENT",
    expired = b.expires_at * 1000 <= clock,
    canChange =
      active &&
      (user.role === "ADMIN" || b.start_at - clock / 1000 >= data.settings.reschedule_hours * 3600);
  return (
    <main className="shell detail-page">
      <Link className="back-link" href="/dashboard">
        <ArrowLeft size={16} />
        Your dashboard
      </Link>
      <div className="booking-page-heading">
        <span className="eyebrow">YOUR NEXT CONVERSATION</span>
        <h1>
          {pending
            ? "You’re one step away."
            : b.status === "COMPLETED"
              ? "A conversation to build on."
              : active
                ? "A little time. A fresh perspective."
                : "Your booking details."}
        </h1>
        <p className="muted">Booking {b.id.slice(0, 8).toUpperCase()}</p>
      </div>
      <div className="profile-layout">
        <div>
          <section className="panel">
            <div className="booking-person-inline">
              {data.expert.photo && <img src={data.expert.photo} alt={b.expert_name} />}
              <div>
                <Link href={`/expert/${b.expert_slug}`}>
                  <h2>{b.expert_name}</h2>
                </Link>
                <p>{data.expert.headline}</p>
              </div>
            </div>
            <div className="session-details">
              <div>
                <CalendarDays />
                <span>
                  When<b>{dateTime(b.start_at)}</b>
                </span>
              </div>
              <div>
                <Clock3 />
                <span>
                  Session
                  <b>
                    {b.service_title} · {(b.end_at - b.start_at) / 60} minutes
                  </b>
                </span>
              </div>
              <div>
                <UserIcon />
                <span>
                  Booked by<b>{b.customer_name}</b>
                </span>
              </div>
            </div>
            <span className="status-tag positive">
              {b.status.toLowerCase().replaceAll("_", " ")}
            </span>
            {b.payment_mode === "TEST" && (
              <span className="status-tag">Local test · no money charged</span>
            )}
            {b.note && (
              <p className="session-note">
                <b>Session goals</b>
                {b.note}
              </p>
            )}
            {active && (
              <div className="soft-banner">
                <Video size={22} />
                <div>
                  <h3>Your meeting space</h3>
                  {b.meet_link ? (
                    <a
                      className="action-button"
                      href={b.meet_link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Join Google Meet
                      <ArrowUpRightIcon />
                    </a>
                  ) : (
                    <p>
                      {b.payment_mode === "TEST"
                        ? "This is a local test booking. A live meeting is not created."
                        : data.integrations.calendar
                          ? "Your meeting link is being prepared and will appear here."
                          : "Google Calendar needs to be connected by the platform admin before a meeting link can be created."}
                    </p>
                  )}
                  <button
                    className="text-link"
                    onClick={() => refresh().catch((e) => setError(e.message))}
                  >
                    Refresh booking
                  </button>
                </div>
              </div>
            )}
          </section>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {(active || pending) && (
            <section className="panel">
              <h2>Manage your session</h2>
              <p className="muted small">
                Reschedule at least {data.settings.reschedule_hours} hours ahead. Full refund until{" "}
                {data.settings.full_refund_hours} hours before;{" "}
                {data.settings.partial_refund_percent}% until {data.settings.partial_refund_hours}{" "}
                hours before. Later cancellations are non-refundable.
              </p>
              <div className="utility-actions">
                {canChange && (
                  <button className="outline-action" onClick={() => setReschedule(!reschedule)}>
                    Change date or time
                  </button>
                )}
                <button className="text-link danger-link" onClick={() => setCancel(!cancel)}>
                  Cancel booking
                </button>
                {!customer && active && b.end_at * 1000 <= clock && (
                  <button
                    className="action-button dark"
                    disabled={busy}
                    onClick={() => run(`bookings/${id}/action`, { action: "complete" })}
                  >
                    Mark completed
                  </button>
                )}
              </div>
              {cancel && (
                <div className="soft-banner">
                  <p>Cancel this booking? Any eligible refund will follow the policy above.</p>
                  <button
                    className="action-button dark"
                    disabled={busy}
                    onClick={() => run(`bookings/${id}/action`, { action: "cancel" })}
                  >
                    Confirm cancellation
                  </button>
                </div>
              )}
            </section>
          )}
          {reschedule && canChange && (
            <SessionPlanner
              expert={data.expert}
              settings={data.settings}
              user={user}
              reschedule={b}
              onRescheduled={() => {
                setReschedule(false);
                refresh();
              }}
            />
          )}
          {customer && b.status === "COMPLETED" && !b.review_id && (
            <section className="panel">
              <h2>How was your conversation?</h2>
              <form
                className="stack-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  run("reviews", { bookingId: id, rating: +rating, body: review });
                }}
              >
                <label>
                  Your rating
                  <select value={rating} onChange={(ev) => setRating(ev.target.value)}>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} stars
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Your experience
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    value={review}
                    onChange={(ev) => setReview(ev.target.value)}
                  />
                </label>
                <button className="action-button" disabled={busy}>
                  Share review
                </button>
              </form>
            </section>
          )}
          <section className="panel">
            <h2>Booking timeline</h2>
            <ol className="timeline">
              {data.history.map((h, i) => (
                <li key={i}>
                  <CheckCircle2 size={17} />
                  <div>
                    <b>{h.status.toLowerCase().replaceAll("_", " ")}</b>
                    <p>{h.detail}</p>
                    <small>{dateTime(h.created_at)}</small>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside>
          <section className="panel planner-panel">
            <h2>Booking summary</h2>
            <div className="cost-list">
              <div>
                <span>Consultation</span>
                <b>{money(b.amount)}</b>
              </div>
              <div>
                <span>Platform fee</span>
                <b>{money(b.fee)}</b>
              </div>
              <div>
                <span>Tax</span>
                <b>{money(b.tax)}</b>
              </div>
              <div className="total">
                <b>Total</b>
                <b>{money(b.total)}</b>
              </div>
            </div>
            <p className="quiet-note">
              Payment: {data.payment.status.toLowerCase().replaceAll("_", " ")}
            </p>
            {data.payment.refund_amount > 0 && (
              <p className="payment-notice">
                Refund: {money(data.payment.refund_amount)} ·{" "}
                {data.payment.status === "REFUND_PENDING" ? "processing" : "recorded"}
              </p>
            )}
            {pending &&
              customer &&
              (expired ? (
                <div className="soft-banner">
                  <p>This reservation has expired. Choose an available time to book again.</p>
                  <Link className="action-button" href={`/expert/${b.expert_slug}`}>
                    Choose another time
                  </Link>
                </div>
              ) : (
                <>
                  {b.payment_mode === "TEST" ? (
                    <>
                      <p className="payment-notice">
                        Local test checkout. No money will be charged and no live meeting will be
                        created.
                      </p>
                      <button
                        className="action-button full-width"
                        disabled={busy || !data.integrations.testMode}
                        onClick={() => run("payments/test", { bookingId: id })}
                      >
                        {busy ? "Confirming…" : "Confirm test booking"}
                        <ArrowRight size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="action-button full-width"
                        disabled={busy || !data.integrations.payments}
                        onClick={pay}
                      >
                        Pay {money(b.total)}
                        <ArrowRight size={16} />
                      </button>
                      {!data.integrations.payments && (
                        <p className="quiet-note">
                          Payments need to be connected by the platform admin.
                        </p>
                      )}
                    </>
                  )}
                  <p className="quiet-note">
                    This time is held for{" "}
                    {Math.max(0, Math.ceil((b.expires_at - clock / 1000) / 60))} minutes.
                  </p>
                </>
              ))}
            <Link className="text-link" href="/dashboard">
              Need help? Open your support inbox →
            </Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
function UserIcon() {
  return <span className="avatar-circle small-avatar">U</span>;
}
function ArrowUpRightIcon() {
  return <ArrowRight size={16} />;
}

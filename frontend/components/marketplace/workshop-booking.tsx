"use client";
import { useState } from "react";
import { api } from "@/lib/client";
export function WorkshopBooking({
  id,
  signedIn,
  price,
}: {
  id: string;
  signedIn: boolean;
  price: number;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(false);
  return (
    <>
      <p className="quiet-note">
        {price
          ? "Paid seats currently use local test checkout. No money is charged."
          : "Reserve a complimentary seat."}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="action-button full-width"
        disabled={busy || done}
        onClick={async () => {
          if (!signedIn) {
            window.location.assign("/login");
            return;
          }
          setBusy(true);
          try {
            await api("workshops/book", { id });
            setDone(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {done ? "Seat reserved — view your dashboard" : busy ? "Reserving…" : "Reserve a seat"}
      </button>
      {done && (
        <a className="text-link" href="/dashboard">
          Open dashboard →
        </a>
      )}
    </>
  );
}

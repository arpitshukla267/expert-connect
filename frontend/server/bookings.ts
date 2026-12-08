import { cookies } from "next/headers";
import { AppError, assert } from "./auth";
import type { Booking, User } from "@/lib/domain";

const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:5000";

/**
 * Loads a booking from the backend to verify participant authorization on the server page.
 */
export async function getBooking(bookingId: string, _user: User): Promise<Booking> {
  const cookieStore = await cookies();
  const token = cookieStore.get("ec_session")?.value;
  const res = await fetch(`${BACKEND_URL}/api/bookings/${encodeURIComponent(bookingId)}`, {
    headers: token ? { Cookie: `ec_session=${token}` } : {},
    cache: "no-store",
  });
  if (!res.ok) {
    throw new AppError(res.status, "Booking not found.");
  }
  const json = (await res.json()) as { data?: { booking?: Booking } };
  assert(json.data?.booking, "Booking not found.", 404);
  return json.data.booking;
}

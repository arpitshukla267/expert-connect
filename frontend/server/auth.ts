import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@/lib/domain";

const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:5000";

const COOKIE = "ec_session";

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function assert(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new AppError(status, message);
}

/**
 * Resolves the authenticated user from the Express backend using the session cookie.
 * Returns null if not signed in or session is invalid.
 */
export async function currentUser(): Promise<User | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE)?.value;
    if (!token) return null;

    const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
      headers: {
        Cookie: `${COOKIE}=${token}`,
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = (await res.json()) as { data: User | null };
    return json.data || null;
  } catch (err) {
    console.error("Error fetching current user from backend:", err);
    return null;
  }
}

/**
 * Requires a signed-in user, optionally restricted by role.
 * Throws AppError(401/403) for API / action handlers.
 */
export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) throw new AppError(401, "Please sign in to continue.");
  if (roles && !roles.includes(u.role)) {
    throw new AppError(403, "You do not have access to this action.");
  }
  return u;
}

/**
 * Route protection helper for server component pages.
 * Redirects unauthenticated visitors to /login, and unauthorized roles to /dashboard.
 */
export async function pageUser(roles?: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect("/dashboard");
  return u;
}

export async function logout(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (token) {
    try {
      await fetch(`${BACKEND_URL}/api/auth/logout`, {
        method: "POST",
        headers: {
          Cookie: `${COOKIE}=${token}`,
          "Content-Type": "application/json",
          Origin: BACKEND_URL,
        },
        body: JSON.stringify({}),
        cache: "no-store",
      });
    } catch {}
  }
  cookieStore.delete(COOKIE);
}

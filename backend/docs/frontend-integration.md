# Connecting the existing frontend

The backend speaks the exact contract of `app/api/[...path]/route.ts`, so no UI component needs to change.
The frontend is **not modified by this delivery**. Two places still talk to the old SQLite/D1 layer and must be pointed at
this API when you are ready to switch over.

## 1. Browser calls (`lib/client.ts` → `fetch('/api/…')`)

Forward `/api/*` to the backend so the cookie stays same-site (`COOKIE_SAME_SITE=lax`):

```ts
// next.config.ts
const nextConfig: NextConfig = {
  async rewrites() {
    return { beforeFiles: [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL}/api/:path*` }] };
  },
};
```

`beforeFiles` is needed because the old `app/api/[...path]/route.ts` would otherwise win; once switched you can delete it.
(This project runs on vinext; if rewrites are not supported there, put a reverse proxy — nginx, Caddy, Cloudflare — in front
and route `/api` to the backend.) Add the frontend's public origin to `ALLOWED_ORIGINS`.

## 2. Server components (`app/**/page.tsx`)

These import `@/server/*` (D1) directly: `app/page.tsx`, `expert/[slug]`, `workshops/[slug]`, `bookings/[id]`, dashboard and
admin pages. Keep the imports and function names, but re-implement the bodies of `server/auth.ts` and `server/catalog.ts`
as `fetch` calls to the backend, forwarding the request cookie:

| Existing call | Backend endpoint |
|---|---|
| `currentUser()` / `pageUser()` | `GET /api/auth/me` |
| `listExperts()` · `listWorkshops()` · `platformSettings()` | `GET /api/catalog` |
| `expertBySlug(slug)` · `expertReviews(id)` | `GET /api/experts/:slug` |
| `getBooking(id, user)` | `GET /api/bookings/:id` |

Two spots use raw SQL and need a one-line change: `app/page.tsx` (favourites → pass `[]`) and `workshops/[slug]/page.tsx`
(find the workshop by `slug` in the `/api/catalog` list).

## 3. UI controls outside this release's scope

* **Save expert (heart)** → `POST /api/favourites` returns 501 "Saved experts are not available yet."
* **Record external payout** → `POST /api/admin/payout` returns 501.
* The Earnings tab works (derived from paid bookings); payout history is always empty.
Hide these controls when convenient.

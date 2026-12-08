# Expert Connect — Backend

Node.js + Express + MongoDB (Mongoose) API for the Expert Connect marketplace.
It implements the **same HTTP contract the existing Next.js UI already uses** (`/api/<path>`, `{ data }` / `{ error }`,
snake_case fields, unix-second timestamps, paise amounts, `ec_session` cookie), so the UI does not need to change.
See [`docs/frontend-integration.md`](docs/frontend-integration.md) for how to connect it.

## Booking flow

```
Customer → Select Expert → Select Service → Select Slot
  → POST /bookings                 slot held for 10 min (PENDING_PAYMENT)
  → POST /payments/order           Razorpay order (amount comes from our DB, never the browser)
  → Razorpay Checkout in browser
  → Razorpay webhook payment.captured   ← source of truth (browser callback /payments/verify is a fast path)
  → booking CONFIRMED               transaction SUCCESSFUL
  → background job creates Google Calendar event + Meet link, emails + in-app notifications, reminders
  → consultation happens on Google Meet (nothing is hosted on this platform)
  → expert marks COMPLETED (or auto-completes after AUTO_COMPLETE_AFTER_HOURS)
  → customer can POST /reviews
```

## Quick start

```bash
cd backend
cp .env.example .env          # set MONGODB_URI at minimum
npm install
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run seed   # settings, categories, admin
npm run seed:demo             # optional: demo customer + 6 approved experts (not allowed in production)
npm run dev                   # http://localhost:5000  (GET /health, GET /ready)
```

For local development without Razorpay keys set `LOCAL_TEST_MODE=true`; the booking page's test checkout then confirms
bookings without charging anything (refused when `NODE_ENV=production`).

## Modules (`src/modules/*`)

| Module | Responsibility |
|---|---|
| `auth`, `users` | Register / login / logout, DB-backed sessions (hashed token in an httpOnly cookie), password change, profile. Roles: CUSTOMER, EXPERT, ADMIN (admins only via `npm run seed`). |
| `experts` | Profile, services, weekly availability, blocked dates, approval status, slot calculation. |
| `catalog` | Public marketplace data: experts, categories, settings, workshops. |
| `bookings` | Create (slot hold), cancel (refund policy), reschedule, complete, history; customer booking history via the dashboard. |
| `payments` | Razorpay order, checkout verification, **signed webhook**, refunds. The `Transaction` model stores order / payment / refund ids and status. |
| `jobs` | Queue + worker: Google Meet creation, emails, reminders, refunds. Retries with backoff; admin can retry blocked jobs. |
| `reviews` | One review per completed session; admin can hide; rating is kept on the expert. |
| `tickets` | Customers and experts raise tickets; admins reply and set status. |
| `workshops` | Experts create workshops; customers reserve seats (atomic capacity). |
| `notifications` | In-app notifications (booking, payment, cancellation, reschedule, reminders, Meet ready…). |
| `admin`, `dashboard` | Experts, users, categories, settings, reviews, tickets, workshops, jobs; role-scoped dashboard payload including payments. |

## API (all under `/api`)

Success: `{ "data": … }`. Failure: `{ "error": "message" }` with an HTTP status.

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/auth/me` | any | `data: null` when signed out |
| POST | `/auth/register` · `/auth/login` · `/auth/logout` · `/auth/password` | any / signed in | |
| POST | `/profile` | signed in | name, phone, city |
| GET | `/catalog` · `/experts/:slug` · `/slots?expert=&service=&date=&exclude=` | public | |
| POST | `/expert/profile` · `/expert/submit` · `/expert/services` · `/expert/service/remove` · `/expert/availability` · `/expert/blocked` · `/expert/workshops` | expert | |
| POST | `/bookings` | customer | `{ expertId, serviceId, start, note }` |
| GET | `/bookings/:id` | customer / expert / admin of that booking | booking, expert, history, payment |
| POST | `/bookings/:id/action` | participants | `{ action: cancel \| reschedule \| complete, start?, reason? }` |
| POST | `/payments/order` · `/payments/verify` | customer | Razorpay Checkout |
| POST | `/payments/test` | customer | local test checkout only |
| POST | `/payments/webhook` | Razorpay | HMAC-verified raw body |
| POST | `/reviews` · `/tickets` · `/workshops/book` · `/notifications/read` | signed in | |
| GET | `/dashboard` · `/notifications` · `/tickets` | signed in | role-scoped |
| POST | `/admin/expert` · `/admin/user` · `/admin/category` · `/admin/settings` · `/admin/review` · `/admin/ticket` · `/admin/workshop` · `/admin/jobs/retry` | admin | |
| POST | `/jobs/run` | admin or `Authorization: Bearer $CRON_SECRET` | run due jobs now |

Amounts are integer **paise**. Times are unix **seconds**.

## Razorpay setup

1. Put `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in `.env`.
2. Dashboard → Webhooks → add `https://<your-api-host>/api/payments/webhook`, choose a secret, and set it as
   `RAZORPAY_WEBHOOK_SECRET`. Enable events: `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`.
3. Auto-capture is recommended; if your account uses manual capture, `/payments/verify` captures for you.

## Google Meet setup

Meetings are created in a Google Calendar with `conferenceData` (Meet). Provide `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET` and a `GOOGLE_REFRESH_TOKEN` for the calendar owner (scope
`https://www.googleapis.com/auth/calendar.events`). Both participants receive the invite. If Google isn't connected yet,
bookings still confirm; the job is held as *blocked* and the booking shows "setup required" until you connect it and press
**Retry** in the admin dashboard. The same Meet room is kept when a session is rescheduled.

## Design decisions worth knowing

* **No double booking.** Each booking stores the 15-minute cells it occupies; a *partial unique index* on
  `(expertId, cell)` where `holdsSlot = true` lets MongoDB itself reject a conflicting booking — no transactions or
  replica set required. Unpaid holds release after 10 minutes; cancelled/completed bookings release immediately.
* **Payments are idempotent.** Browser callback, webhook and webhook redeliveries all go through one `settlePayment`.
  A payment that can no longer be honoured (cancelled, slot taken, session started) is **refunded automatically**.
  Webhook events are de-duplicated by `x-razorpay-event-id`; signatures are checked over the raw body.
* **Everything slow is a job.** Confirming a booking never waits on Google or email.
* **Security.** scrypt password hashing, hashed session tokens, CSRF defence via an allow-listed `Origin` + JSON-only
  writes, Mongo-backed rate limits on login/register/tickets, helmet, request size limits, no secrets in logs, customers
  never receive commission data, Meet link only shown after payment.
* **Not built (by design):** customer wallet, in-platform chat, favourites, file sharing, in-platform video, expert payouts.
  The UI still has Save-expert and Payout controls; they return a clear "not available" message (HTTP 501) and the
  dashboard returns `saved: []` / `payouts: []`. The earnings table is derived read-only from paid bookings.
* **Paid workshops** still use the existing behaviour (free seats and test checkout only) until a paid checkout UI exists.

## Scripts

`npm start` · `npm run dev` · `npm run worker` (when `RUN_WORKER=false`) · `npm run seed[:demo]` ·
`npm test` (unit) · `npm run test:integration` (needs `npm install`) · `npm run check` (offline import check).

## Scaling notes

Run several API instances behind a load balancer: sessions, rate limits, job claims and the slot guard all live in
MongoDB. Set `TRUST_PROXY` to your proxy count. Run the worker in its own process with `RUN_WORKER=false` on the API
instances. Admin dashboard lists are capped (500 rows) — add pagination before the data grows beyond that.

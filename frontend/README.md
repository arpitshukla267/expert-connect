# ExpertConnect — local developer handoff

This is a working local marketplace prototype with customer, consultant and platform-admin accounts. It preserves the white/coral discovery UI, uses complete expert cards and opens full consultant profile pages. It is intended for a developer to extend before a public launch.

## Run locally

```sh
npm ci
npm run build
npm run setup:local
npm run dev -- --hostname 127.0.0.1
```

Open `http://localhost:5173`. Demo login details are generated in `../outputs/local-access.md`. The setup creates 20 sample consultants, 10 categories and 5 workshops. It applies only pending local migrations and uses insert-if-missing seed data; it does not overwrite existing accounts or profile edits.

Data is persisted in `.wrangler/state`. Keep that folder to retain local accounts and bookings. It contains private application data and is ignored by Git. `.dev.vars` stores local secrets and is also ignored. Do not deploy demo credentials or the local seed.

## Where to change things

| Change | Source |
| --- | --- |
| Homepage layout and direct search | `components/marketplace/marketplace.tsx` |
| Six guidance areas, topic lists and discovery mappings | `lib/guidance.ts` |
| Guidance landing sections and styling | `components/marketplace/guidance-sections.tsx`, `app/guidance.css` |
| Consultant card, photo and price grouping | `components/marketplace/expert-card.tsx` |
| Shared navigation | `components/marketplace/header.tsx` |
| Original visual styling | `app/globals.css` |
| Card, profile, dashboard and responsive styling | `app/platform.css` |
| Full consultant profile | `app/expert/[slug]/page.tsx` |
| Slot and session controls | `components/marketplace/session-planner.tsx` |
| Sign-in and registration form | `components/marketplace/auth-form.tsx` |
| Role-specific dashboard UI and forms | `components/marketplace/dashboard.tsx` |
| Booking checkout and management | `components/marketplace/booking-page.tsx` |
| Typed client/server data contracts | `lib/domain.ts` |
| Client request wrapper | `lib/client.ts` |
| API routing and request validation | `app/api/[...path]/route.ts`, `server/validation.ts` |
| Password hashing, cookie sessions, role checks | `server/auth.ts` |
| Expert discovery and dashboard queries | `server/catalog.ts`, `server/dashboard.ts` |
| Timezone conversion and slot generation | `server/scheduling.ts` |
| Booking state, price snapshots and earnings | `server/bookings.ts` |
| Razorpay, Google Calendar and email adapters | `server/integrations.ts` |
| Database adapter and environment config | `server/db.ts` |
| Schema and database constraints | `db/schema.ts`, `drizzle/*.sql` |
| Demo content | `scripts/setup-local.mjs`, `lib/marketplace.ts` |

The public UI reads the database. `lib/marketplace.ts` is seed content, not the live source of prices or availability. Brand name, commission, fees, tax and cancellation cutoffs can be edited in Admin → Settings. The document title/favicon remain in `app/layout.tsx` and `public/favicon.svg`.

The homepage groups existing expertise into Finance, Business, Career & Jobs, Skills, Online Earning and Legal using `lib/guidance.ts`. This does not rewrite stored consultant categories or account data. Online Earning matches explicit category/skill declarations; it shows an empty state until a matching approved expert is available. Unsupported audio calling and independent credential verification are not advertised as active features. The page uses reviewed-profile and one-to-one consultation wording instead.

## Architecture and rules

React + TypeScript, Next-compatible App Router through Vinext/Vite, Cloudflare D1 (SQLite) and Drizzle schema migrations. This is the existing project runtime; it is not a Prisma/PostgreSQL implementation. A developer can replace `server/db.ts` and its prepared SQL queries to use another database. Keep the UI contracts in `lib/domain.ts` stable during that migration. Split the catch-all API route and dashboard tabs into feature modules as the product grows.

- Public signup supports CUSTOMER and EXPERT only. Admin is provisioned by local setup, never by a client-selected signup role.
- HTTP-only same-site session cookies reference hashed database tokens. Passwords use salted PBKDF2. Mutations require a same-origin JSON request. Authorization and ownership checks run on the server.
- Consultant profiles start as DRAFT, then SUBMITTED for admin approval. Approval makes them discoverable; edits return an approved profile for review. Rejected applicants can revise and resubmit; suspended profiles need an admin.
- Prices are integer paise. The server calculates session amount, fee, tax and commission, then stores a booking snapshot. Do not trust client prices.
- Pending payment reserves a slot for 10 minutes. Database triggers reject overlapping active reservations. Cancellation releases the time; expired holds no longer block availability. Booking status may still show pending after expiration; the booking page displays that the hold expired.
- Reviews require a completed customer-owned session. Ledger entries and successful payment effects are idempotent per booking.
- Financials use TEST or LIVE mode. TEST earnings are never payable. Admin payout recording tracks a transfer performed separately; it does not transfer money.

## Live services and remaining production work

Local checkout is enabled by `LOCAL_TEST_MODE=true` only on loopback hostnames. It explicitly labels test bookings and never charges money or fabricates meeting links. Disable this flag outside local development.

`.env.example` lists provider configuration. Put values in `.dev.vars` locally, and a deployment secret store later. Razorpay checkout creates orders server-side, verifies HMAC signatures, and fetches the captured payment before confirming. Its webhook is `POST /api/payments/webhook`. Google Calendar uses an OAuth refresh token and creates conference data only for paid live bookings. Resend handles email delivery. These adapters have not been validated against live provider credentials.

`POST /api/jobs/run` accepts an admin session or `Authorization: Bearer <CRON_SECRET>`. An external scheduler must call it regularly for live calendar creation, reminders and refunds. Admin → Integrations exposes status and retry controls. Scheduler hosting, OAuth consent setup and production domain configuration are not included.

Before public launch, the developer should complete live payment/refund reconciliation (including late-payment review and ambiguous provider retries), durable job leases/recovery, provider sandbox tests, email verification and password recovery, monitoring, backups and migrations on the chosen production database. Review password hashing and rate limiting for the deployment runtime. Paid workshop checkout currently supports local test reservations only; free seats work without a gateway. Workshop meeting links/cancellation/refunds and automated bank payouts are not implemented. Replace sample profiles and review sample credentials before publishing.

This scope is deliberate: a usable local version with clear extension points, not a claim that every external production service has been configured.

## Verification and code formatting

```sh
npm run typecheck
npm run build
npm run test:integration
npm run format
```

Integration tests run against `localhost:5173`. They verify the three account roles, permissions, consultant approval, simultaneous slot contention, authoritative pricing, idempotent test checkout, reschedule/refund, favourites, support, workshop reservations and logout. They create isolated QA accounts and disable them after the test; their records remain available for inspection. Results are saved in `../outputs/verification.md`.

## Original runtime reference

The starter documentation below is retained for the developer's runtime reference. Its optional ChatGPT mock-auth section does not apply to this app: mock auth is disabled and application accounts use `server/auth.ts`.

---

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git is required only for publishing

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For browser QA on managed Linux, use `sites-preview start`. The project's dev script runs Vite and accepts the supervisor's `--host 0.0.0.0 --port 4173 --strictPort` arguments. The internal browser uses `http://terminal.local:4173/`; it is not a user-facing URL. The supervisor owns the preview lifecycle. The ignored local profile survives the supervisor's cleared process environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

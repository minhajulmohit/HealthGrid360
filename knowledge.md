# HealthGrid360 — Project Knowledge

## What this is

HealthGrid360 (shown as "HealthGrid 360" in the UI) is a healthcare platform: patients find doctors, book slots, pay with Stripe, and use AI triage; operators (doctors/clinic staff) manage slots, patient queues, consultations, and prescriptions; admins verify doctors, audit payments, and view analytics.

It is an npm workspaces monorepo with two applications:

- `healthgrid360_client/` — Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn-style UI (`components/ui`), Framer Motion, React Hook Form + Zod, Sonner, Recharts. Better Auth runs here in `src/app/api/auth/[...all]/route.ts`.
- `healthgrid360_server/` — Express 5, TypeScript, MongoDB via Mongoose, JWT verification with `jose`, Zod, Stripe, Gemini (`@google/genai`), ImgBB uploads.

## Key locations

### Client (`healthgrid360_client/src/`)

- `app/(public)/` — home, doctors, departments, about, contact, legal, `/doctors/[id]`, `/profile`.
- `app/(auth)/` — login, register, forgot-password, callback.
- `app/(dashboard)/dashboard/{patient,operator,admin}/…` — role dashboards. Actual URLs use `/dashboard/<role>/…`; `src/lib/dashboard-routes.ts` maps old `/patient/...` style paths to the canonical ones. Admin includes `/dashboard/admin/departments` for viewing, adding, editing, and deleting departments (delete is a soft delete via `isActive: false`, blocked while verified specialists are assigned).
- `app/payment/{success,cancel,fail}/page.tsx` — Stripe return pages (use `components/payment/PaymentReturnPage.tsx`).
- `app/api/ai-assistant/route.ts` — server route that forwards triage to the API and adds verified doctors from the recommended department.
- `components/{ui,shared,features,dashboard,doctors,payment,home,ai,providers}` — UI by purpose.
- `lib/` — auth (`auth.ts` server, `auth-client.ts` client), `api-client.ts`, and domain helpers.
- `proxy.ts` — Next.js request guard. It redirects requests under `/dashboard` to `/login` when no Better Auth session cookie is present. (Next.js 16 uses `proxy.ts` in place of the older middleware file.)
- `AGENTS.md` — Next.js agent notes. Installed Next.js has breaking changes; read `healthgrid360_client/node_modules/next/dist/docs/` before writing Next code. `next dev` rewrites this block.

### Server (`healthgrid360_server/src/`)

- `app.ts` — Express app, CORS, JSON body limits, Stripe webhook mounted with `express.raw()` before `express.json()`.
- `server.ts` — connects DB and starts listener (plain Node entry).
- `vercel.ts` — serverless handler used by `vercel.json`; connects DB lazily and only skips DB on `GET /`.
- `app/config/db.ts` — Mongo connection and index preflight.
- `app/middlewares/` — `auth.ts` (`optionalAuth`, `requireAuth`, `requireRole`), `maintenanceMode.ts`, `operatorAccess.ts`, `validateRequest.ts`, `errorHandler.ts`, `notFound.ts`.
- `app/utils/` — `AppError`, `catchAsync`, `sendResponse`.
- `app/routes/index.ts` — central router. `/api/health` and `/api/system/maintenance-status` are public; all other routes pass `optionalAuth` and `maintenanceModeGate`.
- `app/modules/<feature>/` — layered modules (`*.interface/model/validation/controller/service/route.ts`): `auth`, `user` (also `patient.route.ts` for wishlist), `doctor`, `slot`, `appointment` (plus `booking-collision.ts`), `department`, `payment` (+ `stripe.config.ts`), `ai`, `admin`, `notification`, `operatorAnalytics`, `supportTickets`, `upload`.
- `scripts/seed-demo-doctors.ts` — demo doctor seed script.
- `scripts/seed-test-accounts.ts` — creates/updates documented test accounts (Admin, Operator, Patient) with Better Auth password hashes; operator gets an approved Cardiology profile and one slot. Requires `ALLOW_TEST_SEED=1`.
- `test/api.integration.test.ts` — node:test integration/unit tests, no database needed for most cases.
- `API_SPEC.md` — API contract and architecture rules. Note: its route section says `/patient` and `/operator` URLs, but the implemented pages are under `/dashboard/<role>/...`.

## Commands (run from repo root)

- Install: `npm install`
- Both apps: `npm run dev`
- Client only: `npm run dev:client` (Next dev on port 3000)
- Server only: `npm run dev:server` (tsx watch, port 5000)
- Client build: `npm run build` (also `npm run build --workspace=healthgrid360_client`)
- Server build: `npm run build --workspace=healthgrid360_server` (`tsc` to `dist/`)
- Server start: `npm run start:server` (runs `dist/server.js`)
- Server typecheck: `npm run typecheck --workspace=healthgrid360_server`
- Server tests: `npm test --workspace=healthgrid360_server` (runs `tsx --test test/api.integration.test.ts`)
- Client lint: `npm run lint --workspace=healthgrid360_client` (ESLint, `eslint.config.mjs`)
- Seed demo doctors: `npm run seed:demo-doctors --workspace=healthgrid360_server`
- Formatting: Prettier is a root dev dependency (`npx prettier`).

No root `test` or `lint` script; call them with `--workspace`.

## Config and environment

- `healthgrid360_server/.env`: `PORT`, `MONGODB_URI`, `MONGODB_DATABASE` (default `HealthGrid360`), `CLIENT_URL`, `BETTER_AUTH_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `IMGBB_API_KEY`. Templates: `healthgrid360_server/.env.example`.
- `healthgrid360_client/.env.local` (or `.env`): `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `MONGODB_URI`/`MONGODB_URL`, `MONGODB_DATABASE`, `NEXT_PUBLIC_API_BASE_URL`, optional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Template: `healthgrid360_client/.env.example`.
- Both apps must use the same `MONGODB_DATABASE` so Better Auth's `user` collection and feature collections share one database.
- `BETTER_AUTH_URL` in the client and in the server (or the server's fallback `CLIENT_URL`) must resolve to the same origin; tokens are EdDSA-signed with 15-minute expiry and verified against `<issuer>/api/auth/jwks`.
- `NEXT_PUBLIC_API_BASE_URL` in production falls back to `https://healthgrid360server.vercel.app` when unset or pointing at localhost (`client/src/lib/api-client.ts`).
- Vercel deployment env vars are documented in the root `README.md`.

## Conventions and gotchas

- Server relative imports include the `.js` extension (TypeScript `module: NodeNext`). Keep them.
- Server is CommonJS (`"type": "commonjs"`); client uses ESM and path alias `@/*` → `healthgrid360_client/src/*`.
- Server layering: routes define endpoints with Zod validation and `requireAuth`/`requireRole`; controllers only adapt HTTP; services hold business logic and DB queries. Do not put logic or queries in controllers.
- Validate every `req.body`/`req.query` with Zod. Errors go through `AppError` and the central `errorHandler`.
- Roles are `PATIENT`, `OPERATOR`, `ADMIN`. Server checks are the security boundary; client guards are only UX.
- Doctor verification has statuses `PENDING`, `APPROVED`, `REJECTED`; suspended doctors are hidden from public discovery and blocked from operator APIs. Slot creation and rescheduling require a complete operator profile and approved doctor verification.
- Booking collision: only one active (non-`CANCELLED`) appointment per doctor/date/start time; conflicts return `409`. Appointment cancellations use MongoDB transactions, so a replica-set MongoDB is required for local dev.
- Maintenance mode: when `AdminSettingsModel` id `platform` has `maintenanceMode: true`, non-admin API calls receive `503` with code `MAINTENANCE_MODE`; `/auth` routes are exempt. The client has `MaintenanceModeGuard`.
- Stripe webhook `/api/payments/webhook` must stay mounted before `express.json()`. Payment and AI endpoints return a clear service error (`503`) when credentials are missing.
- `apiFetch` in the client requires paths starting with `/api/`, adds the bearer token from `authClient.token()`, and never allows a different origin than `NEXT_PUBLIC_API_BASE_URL`; use `apiFetchPublic` for unauthenticated calls.
- Password rule on sign-up: at least 6 characters, at least one uppercase and one lowercase letter. Google OAuth is optional; both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be set or neither.
- Never put secrets in source or docs. Client env vars without `NEXT_PUBLIC_` stay server-only.
- Root `.npmrc` sets `include=optional` (needed for `@tailwindcss/oxide` optional dependency).
- Next config enables `cacheComponents`, `partialPrefetching`, `reactCompiler`, and the `@tailwindcss/turbopack` CSS loader. Tailwind is configured in CSS (`src/app/globals.css`), not a JS config; `components.json` points to shadcn style `base-nova`.
- The server test uses `node:test` and starts the Express app on an ephemeral port; it does not need a running MongoDB for most tests.

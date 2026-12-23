# HealthGrid360

HealthGrid360 is a full-stack, role-based healthcare booking and telehealth platform. Patients find verified specialists, book in-person or online consultation slots, pay securely with Stripe, and use an AI health assistant for preliminary triage. Doctors and clinic operators manage slots, patient queues, consultations, prescriptions, and earnings. Admins verify doctors, manage clinics and departments, audit transactions, and review platform analytics.

## Live deployment

- Frontend: https://healthgrid360client.vercel.app
- Backend API: https://healthgrid360server.vercel.app
- API health: https://healthgrid360server.vercel.app/api/health
- Source code: https://github.com/minhajulmohit/HealthGrid360

## Test credentials

Use these accounts on the live site (and locally after running the test account seed):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `demo.admin@healthgrid360.com` | `DemoAdmin@1234` |
| Doctor / Operator | `demo.operator@healthgrid360.com` | `DemoOperator@1234` |
| Patient | `demo.patient@healthgrid360.com` | `DemoPatient@1234` |

The operator test account has an approved Cardiology specialist profile and one upcoming demo slot. Public sign-up creates Patient or Doctor/Operator accounts only; Admin accounts are created with the seed script.

## Key features

### Public site

- Animated home page with hero search by specialty or city, featured verified specialists, department cards, a 4-step "How HealthGrid360 Works" section, trust metrics, and a testimonial slider.
- Find Specialists catalog with search, department and fee filters, sorting, and server-side pagination.
- Clinics & Departments directory and individual doctor profile pages with slots and booking actions.
- About, Contact (contact form, support hotline, emergency helpline 999, map, support ticket), Privacy Policy, and Terms pages.
- Responsive navbar with Login/Register when signed out, and an avatar, name, role badge, and role-based dropdown menu when signed in.
- Footer with brand logo, health disclaimer, copyright, quick links, and social links including X.
- Dark and light theme toggle with persistent preference.

### Authentication and authorization

- Better Auth email/password login and optional Google OAuth.
- Roles: `ADMIN`, `OPERATOR`, `PATIENT`.
- Password rule: minimum 6 characters with at least one uppercase and one lowercase letter.
- JWT (EdDSA, 15-minute expiry) sent as a bearer token to the Express API.
- Role-based API middleware returns `401` for missing/invalid tokens and `403` for forbidden roles.
- Next.js request guard redirects protected dashboard routes to `/login` when no session exists.

### Patient dashboard (`/dashboard/patient`)

- Overview, upcoming and completed appointments with status badges (Pending, Confirmed, In Progress, Completed, Cancelled).
- Cancel appointments with real-time backend updates.
- Payment history and downloadable PDF invoices/receipts.
- Saved specialists (wishlist).
- AI Health Triage chat with safety disclaimers and specialist recommendations.
- Profile and settings management, including avatar upload via ImgBB.

### Doctor / Operator dashboard (`/dashboard/operator`)

- Create, edit, and remove consultation slots with date, start/end time, fee, and online/in-person mode. Doctor ID, name, and clinic affiliation come from the authenticated session. Colliding slots/bookings are rejected with `409`.
- Patient queue with appointment progress (Pending -> In Progress -> Completed), attendance, symptom/medical history, digital prescriptions, and downloadable consultation notes.
- Analytics and earnings powered by a MongoDB aggregation pipeline (`/api/analytics/operator` with `$match`, `$group`, `$project`).
- Profile management and verification status.

### Admin dashboard (`/dashboard/admin`)

- Global overview with total revenue, users, appointments, monthly revenue, top doctors, and specialty distribution.
- Doctor verification: review pending applications, inspect credentials, approve or reject, toggle the public verified badge, suspend/reactivate doctors.
- User management: search/filter users and change roles (including Admin) or suspend accounts.
- Clinics & Departments: view the department directory, add departments, and edit or delete existing ones.
- Transaction audit for Stripe payments.
- Support ticket inbox with unresolved count.
- Platform settings and maintenance mode.

### Payments and AI

- Stripe Checkout payment flow with success, fail, and cancel return pages and a signature-verified webhook.
- Payment records store transaction IDs, booking references, status, provider, and timestamps.
- Durable booking flow with Temporal: the patient booking endpoint runs the `appointmentCheckoutWorkflow` workflow, which books the appointment and creates the Stripe Checkout Session as retry-safe steps with idempotency keys. When no Temporal server is configured, booking uses the direct server path instead.
- Gemini-powered AI health assistant backend with triage guidance, department recommendation, verified specialist suggestions, and emergency disclaimers.

### Technical challenges implemented

1. MongoDB aggregation analytics endpoint: `GET /api/analytics/operator` with `$match`, `$group`, and `$project`.
2. Slot collision and double-booking prevention: active appointments with the same doctor, date, and start time are rejected with `409`.
3. Role-based JWT middleware protecting `/api/appointments`, `/api/slots`, and `/api/admin/*` with `401`/`403`.
4. Compound doctor search with department, min/max fee, location filters, sorting, and server-side `.skip()`/`.limit()` pagination.
5. Durable booking with Temporal: appointment creation and Stripe Checkout run as one retry-safe workflow with idempotency keys (details below).

## Temporal booking workflow

The patient booking action in `SlotBookingModal` calls `POST /api/appointments/book`. That route runs the Temporal workflow `appointmentCheckoutWorkflow`:

1. `createAppointment` - creates the PENDING appointment and reserves slot capacity. If the patient already has an active booking for that slot, the step reuses it instead of creating a second one.
2. `getActivePaymentMethod` - checks that Stripe is configured.
3. `initiatePaymentWithProvider` - creates the Stripe Checkout Session and the PENDING payment record. It sends a Stripe `Idempotency-Key` header, so a retry returns the same Checkout Session.

The API uses Temporal only when `TEMPORAL_ADDRESS` is set. Without it, or if the Temporal server or worker is not reachable, the route automatically falls back to the direct server booking path, so live booking keeps working. Server-side validation errors from the workflow are returned to the patient with their HTTP status instead of being retried.

Files:

- `healthgrid360_server/src/app/modules/appointment/booking-workflow.ts` - Temporal client and workflow call from the API.
- `temporal/workflows.mjs` - the workflow definition (`appointmentCheckoutWorkflow`).
- `temporal/activities.mjs` - the activities that call the server service functions.
- `temporal/worker.mjs` - the worker on task queue `healthgrid360-booking`.
- `temporal/booking-safety.mjs` - idempotency keys and the appointment reuse rule.
- `temporal/check.mjs` - tests that a failed step is retried and keys stay the same.
- `temporal/README.md` - full workflow notes.

To enable it locally:

```bash
npm run temporal:server   # local Temporal server on port 7233, Web UI on 8233
npm run temporal:worker   # worker that runs the booking activities
```

Set `TEMPORAL_ADDRESS=localhost:7233` in `healthgrid360_server/.env`, then start the server. To run a booking by hand, use `npm run temporal:start -- <slotId> <patientId>`. Run the workflow tests with `npm run temporal:test`.

To enable it on a deployed server, run the worker next to the API, set `TEMPORAL_ADDRESS` (for example a Temporal Cloud endpoint with `TEMPORAL_API_KEY`, `tls` enabled), `TEMPORAL_NAMESPACE`, and `TEMPORAL_TASK_QUEUE`, then redeploy. Without these values the deployed API uses the direct booking path.

## Tech stack

- Frontend: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn-style UI, Framer Motion, React Hook Form, Zod, Sonner, Recharts, Better Auth.
- Backend: Node.js, Express 5, TypeScript, MongoDB with Mongoose, Zod, JWT verification with `jose`, Stripe, Gemini (`@google/genai`), ImgBB, Temporal TypeScript SDK.
- Database: MongoDB (replica set required for appointment cancellation transactions).

## Repository structure

Both applications live in this single public repository as npm workspaces. The client and server are fully separated into their own workspaces, each with its own `package.json`, environment template, source tree, and build scripts:

```text
HealthGrid360/
├── healthgrid360_client/   # Next.js frontend + Better Auth API routes
├── healthgrid360_server/   # Express REST API server
├── temporal/               # Temporal workflow, worker, activities, tests
├── package.json            # Workspace scripts
└── README.md
```

## Local setup

### Prerequisites

- Node.js 20+
- npm
- MongoDB connection string (Atlas or a local replica set)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the templates and fill in values:

```bash
cp healthgrid360_client/.env.example healthgrid360_client/.env
cp healthgrid360_server/.env.example healthgrid360_server/.env
```

Both apps must use the same MongoDB database so Better Auth's `user` collection and the API collections share one database. `BETTER_AUTH_URL` on both sides must resolve to the same origin.

Client (`healthgrid360_client/.env`):

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_SECRET` | Long random secret for Better Auth |
| `BETTER_AUTH_URL` | Public app origin, e.g. `http://localhost:3000` |
| `MONGODB_URI` or `MONGODB_URL` | MongoDB connection string |
| `MONGODB_DATABASE` | Database name, default `HealthGrid360` |
| `NEXT_PUBLIC_API_URL` | Backend API origin, e.g. `http://localhost:5000` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google sign-in (set both or neither) |

Server (`healthgrid360_server/.env`):

| Variable | Purpose |
| --- | --- |
| `PORT` | API port, default `5000` |
| `MONGODB_URI` or `MONGODB_URL` | MongoDB connection string |
| `MONGODB_DATABASE` | Database name, default `HealthGrid360` |
| `CLIENT_URL` | Frontend origin for CORS and Stripe return URLs |
| `BETTER_AUTH_URL` | Better Auth issuer used for JWKS JWT verification |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe payment credentials |
| `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` | Optional Stripe return URLs |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | AI health assistant |
| `IMGBB_API_KEY` | Image upload for profile images |
| `TEMPORAL_ADDRESS` | Temporal server address. Leave empty to use direct booking |
| `TEMPORAL_NAMESPACE` | Temporal namespace, default `default` |
| `TEMPORAL_TASK_QUEUE` | Temporal task queue, default `healthgrid360-booking` |
| `TEMPORAL_API_KEY` | Temporal Cloud API key, optional (enables TLS) |

### 3. Start both applications

```bash
npm run dev
```

Or in separate terminals:

```bash
npm run dev:client
npm run dev:server
```

- Frontend: http://localhost:3000
- API health: http://localhost:5000/api/health

### 4. Optional data seeding

Seed the documented test accounts (Admin, Operator, Patient):

```bash
ALLOW_TEST_SEED=1 npm run seed:test-accounts --workspace=healthgrid360_server
```

Seed 10 fictional demo doctor profiles and future slots (requires the default departments):

```bash
ALLOW_DEMO_SEED=1 npm run seed:demo-doctors --workspace=healthgrid360_server
```

For a remote staging database, the demo doctor script also requires `ALLOW_REMOTE_DEMO_SEED=1` and refuses production databases. The test account seed updates only the three documented demo accounts and the demo operator profile/slot.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run client and server together |
| `npm run dev:client` | Run Next.js dev server |
| `npm run dev:server` | Run Express dev server |
| `npm run build` | Production build of the client |
| `npm run build --workspace=healthgrid360_server` | TypeScript build of the server |
| `npm run typecheck --workspace=healthgrid360_server` | Server typecheck |
| `npm test --workspace=healthgrid360_server` | Server integration tests |
| `npm run temporal:server` | Local Temporal dev server and Web UI |
| `npm run temporal:worker` | Temporal worker for booking activities |
| `npm run temporal:test` | Temporal workflow tests |
| `npm run temporal:start -- <slotId> <patientId>` | Run one booking workflow by hand |
| `npm run lint --workspace=healthgrid360_client` | Client lint |

## Vercel deployment

Configure the frontend Vercel project with:

- `NEXT_PUBLIC_API_URL=https://healthgrid360server.vercel.app`
- `BETTER_AUTH_URL=https://healthgrid360client.vercel.app`
- `BETTER_AUTH_SECRET=<stable-random-secret>`
- `MONGODB_URI=<same-database-connection-string-as-the-backend>`
- `MONGODB_DATABASE=HealthGrid360`

Configure the backend Vercel project with `CLIENT_URL` and `BETTER_AUTH_URL` both set to the frontend production origin (`https://healthgrid360client.vercel.app`), and use the same MongoDB connection string/database as the frontend. Better Auth runs in the frontend's `/api/auth` route; its client uses the current site origin, not the backend API origin. Redeploy both projects after changing environment variables.

Configure Stripe on the backend Vercel project:

- `STRIPE_SECRET_KEY=<live-or-test-secret-key>`
- `STRIPE_WEBHOOK_SECRET=<webhook-signing-secret>`
- `STRIPE_SUCCESS_URL=https://healthgrid360client.vercel.app/payment/success`
- `STRIPE_CANCEL_URL=https://healthgrid360client.vercel.app/payment/cancel`

`STRIPE_SUCCESS_URL` and `STRIPE_CANCEL_URL` may be omitted when `CLIENT_URL` already points to the frontend production origin. In that case the server automatically uses `/payment/success` and `/payment/cancel`.

## Quality and security notes

- Secrets and API keys stay in environment files; no credentials are committed to source.
- No browser `alert()`, `confirm()`, or `prompt()` calls; feedback uses Sonner toasts.
- No lorem ipsum placeholder content; medical content is realistic.
- Dashboard routes use canonical `/dashboard/<role>/...` paths and preserve sessions on reload through Better Auth cookies and the request guard.
- Server-side validation and role checks are the security boundary; client guards are for user experience.

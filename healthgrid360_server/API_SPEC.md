# HealthGrid 360 API Specification

This document records the Express.js API contract for the HealthGrid 360
healthcare platform. The product may also be referred to as CareSync. Module
implementation status is described alongside each feature.

## Master Project Architecture

### Project and Technology

- Product: CareSync / HealthGrid 360.
- Monorepo: separate Next.js client and Express.js server applications.
  In this repository they are currently named `healthgrid360_client/` and
  `healthgrid360_server/`.
- Frontend: Next.js App Router, TypeScript, Tailwind CSS v4, Framer Motion,
  Lucide icons, ShadCN UI primitives, React Hook Form, Zod, and Sonner.
- Backend: Node.js, Express.js, TypeScript, MongoDB with Mongoose, Better Auth,
  JWT-aware authentication middleware, Zod, date-fns, SSLCommerz, and Stripe.
- Design system: Linear-inspired dark glass surfaces, ambient glows and subtle
  borders; healthcare-focused Dribbble visual polish; Apple HIG clarity,
  accessibility, and responsive behavior.
- Store `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `MONGODB_URI`, and
  `MONGODB_DATABASE` in the Next.js server environment
  (`healthgrid360_client/.env.local`). Keep secrets unprefixed so Next.js does
  not expose them to the browser.
- Store `MONGODB_URI`, `MONGODB_DATABASE`, `PORT`, `CLIENT_URL`, and payment/AI
  provider credentials in `healthgrid360_server/.env`. Configure `IMGBB_API_KEY`
  there for operator profile image uploads. Never copy secret values into
  source or documentation.
- Use the same `MONGODB_DATABASE` value in the Next.js auth runtime and Express
  server. Both default to `HealthGrid360` so Better Auth accounts and feature
  collections are stored in the same database.

### Roles and Access Control

- `PATIENT`: finds doctors, books slots, reviews appointments and payments, and
  uses AI health triage.
- `OPERATOR`: doctors, specialists, and clinic staff who manage slots, patient
  queues, consultations, and prescriptions.
- `ADMIN`: verifies doctor credentials, reviews platform analytics, and audits
  transactions.
- Enforce roles on the server for protected operations; client-side navigation
  and role checks are UX controls, not security boundaries.

### Navbar and Account State

- While signed out, show Home, Doctors, Departments, How It Works, and AI
  Assistant, plus Login and Register actions.
- While signed in, show the user's avatar (or initials), full name, and role
  badge. Use role-specific menu entries for patients, operators, and admins,
  plus Profile and Sign Out.
- Show a loading skeleton while Better Auth resolves the session. Sign Out must
  call Better Auth, report the result, and return the user to the public home.
- The requested dashboard URL convention is `/dashboard/{patient|operator|admin}`.
  The current App Router route group `(dashboard)` does not add a URL segment,
  so the implemented pages currently resolve to `/patient`, `/operator`, and
  `/admin` (and their nested paths). Keep links aligned with actual routes unless
  a URL migration and redirects are implemented.

### Frontend Organization

- Keep route pages under `healthgrid360_client/src/app/`.
- Keep reusable UI primitives under `src/components/ui/`.
- Keep shared site components under `src/components/shared/` and feature
  components under `src/components/features/`.
- Put client/server auth integration and shared role-route helpers under
  `src/lib/`; never move server secrets into the client bundle.

### Backend Feature Modules and Responsibilities

All backend features belong under
`healthgrid360_server/src/app/modules/`, with the modules `auth`, `user`,
`doctor`, `slot`, `appointment`, `department`, `payment`, `ai`, `admin`, and
`notification`, `operatorAnalytics`, and `upload`.
Each module uses the applicable files from these layers:

- `*.interface.ts`: TypeScript contracts and domain types.
- `*.model.ts`: Mongoose schema, indexes, and document methods.
- `*.validation.ts`: Zod schemas for request bodies, params, and queries.
- `*.controller.ts`: async HTTP adaptation and response handling through
  `catchAsync`; no business logic or direct database queries.
- `*.service.ts`: business logic, database work, aggregations, collision checks,
  and third-party integrations.
- `*.route.ts`: endpoint definitions, request validation, auth, and role guards.

Keep environment/database configuration in `app/config/`, middleware in
`app/middlewares/`, shared helpers in `app/utils/`, and the central router in
`app/routes/index.ts`. `app.ts` configures Express and global middleware;
`server.ts` connects to MongoDB and starts the listener.

### Core Data and Reliability Rules

- Prevent slot collisions by checking a doctor's existing time ranges before
  creating a slot.
- Prevent duplicate booking of a slot with an atomic/transactional operation or
  an equivalent database-enforced invariant; a non-atomic pre-check alone is
  not sufficient under concurrent requests.
- Build admin revenue and doctor-performance reports with MongoDB aggregation
  stages such as `$match`, `$group`, and `$project`.
- Keep generated code modular, self-documenting, typed, accessible, and
  entry-level readable. Surface errors explicitly and validate untrusted input.

## Backend Stack

- Node.js and Express.js
- TypeScript
- MongoDB with Mongoose
- Better Auth
- Zod request validation
- date-fns
- SSLCommerz and Stripe
- Gemini SDK for AI triage

## Authentication — `/api/auth`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/auth/sign-up` | Public | Create an account with email, password, role (`PATIENT` or `OPERATOR`), and name. |
| POST | `/api/auth/sign-in` | Public | Authenticate with Better Auth. |
| GET | `/api/auth/me` | Authenticated | Return the active session and user details. |
| GET | `/api/auth/token` | Authenticated | Issue a short-lived JWT for Express API requests. |
| GET | `/api/auth/jwks` | Public | Publish the signing public keys used to verify JWTs. |

Better Auth signs API tokens with EdDSA and a 15-minute expiry. The Express
`requireAuth` middleware verifies the bearer token with JOSE against the JWKS
endpoint, including issuer and audience checks; `requireRole` applies role
authorization. Keep the auth app's `BETTER_AUTH_URL` and the API's
`BETTER_AUTH_URL` (or fallback `CLIENT_URL`) set to the same origin.
Better Auth owns sign-up, sign-in, token, and JWKS endpoints in the Next.js
auth handler. Express implements `/api/auth/me` for the verified API token.

## Users — `/api/users`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/users/me` | Authenticated | Return the active user's persisted profile and operator verification status. |
| PATCH | `/api/users/me` | Authenticated | Update name and image; operators may save required verification fields, optional biography/practice details, social links, intro video, and accessibility preferences. Incomplete profile fields may be saved as drafts. |
| GET | `/api/users` | Admin | Return paginated user records without credential data. |
| POST | `/api/upload` | Operator | Validate a JPEG, PNG, or WebP image up to 5 MB and forward it to ImgBB; requires server-side `IMGBB_API_KEY`. |

These user routes use the Better Auth `user` collection in the shared
`MONGODB_DATABASE`.

## Doctors — `/api/doctors`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/doctors` | Public | Search doctors by department, fee range, location, and rating; paginate with `skip` and `limit`. |
| GET | `/api/doctors/top-rated` | Public | Return top-rated verified doctors for the home page. |
| GET | `/api/doctors/:id` | Public | Return a doctor profile and available slots. |
| POST | `/api/doctors` | Admin or Operator | Create a doctor profile. |
| POST | `/api/doctors/verification-request` | Operator | Submit an eligible specialist profile for Admin review; requires all eight core profile fields, including an HTTPS BMDC certificate link. |
| GET | `/api/doctors/verification/pending` | Admin | List paginated doctor profiles awaiting verification. |
| PATCH | `/api/doctors/:id/verify` | Admin | Approve a complete doctor's BMDC credentials and create an idempotent verification notification. |

Doctor records carry `PENDING`, `APPROVED`, or `REJECTED` verification status.
Suspended doctors are excluded from public discovery; their operator APIs are
blocked until reactivated. Public doctor discovery and profile reads include
verified, non-suspended doctors only.
Verification requests require a full name, phone number, uploaded avatar, BMDC
registration number and HTTPS certificate link, active specialty, degrees, and
default consultation fee. Draft profile changes may still be saved without
completing these fields; the certificate link is required before requesting
verification or approving the doctor.
Biography, experience, clinic address, spoken languages, professional links,
and a YouTube/Vimeo introduction are optional profile-score boosters.

## Departments — `/api/departments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/departments` | Public | Return all active departments, including the seeded specialty catalog, with doctor counts. |
| POST | `/api/departments` | Admin | Add a medical specialty. |

## Appointment Slots — `/api/slots`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/slots/doctor/:doctorId` | Public | Return a doctor's slots for schedule management. |
| GET | `/api/slots/access` | Operator | Return profile completeness and verification status before slot creation. |
| POST | `/api/slots` | Operator | Create appointment slots with collision prevention. |
| PATCH | `/api/slots/:id/schedule` | Operator | Edit an unbooked slot's date, time, fee, currency, mode, or capacity after collision validation. |
| PATCH | `/api/slots/:id` | Operator | Update slot availability when no existing bookings would be affected. |
| DELETE | `/api/slots/:id` | Operator | Remove a slot. |

These slot endpoints use the authenticated operator identity from the verified
JWT, validate future time windows, and reject overlaps with all existing slots,
including paused slots. Schedule writes are serialized per operator and date.
Booked slots cannot be rescheduled, paused, or deleted. Creation and rescheduling
require a complete operator profile and approved doctor verification on the
server, even when the frontend guard is bypassed.

## Notifications — `/api/notifications`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/notifications` | Authenticated | Return the signed-in user's full notification history, newest first, and unread count. |
| PATCH | `/api/notifications/:id/read` | Authenticated | Mark one of the signed-in user's notifications as read. |
| PATCH | `/api/notifications/read-all` | Authenticated | Mark all of the signed-in user's notifications as read while retaining their history. |

Doctor approval creates a recipient-scoped success notification. Notification
reads are restricted to the authenticated recipient; approval event keys
prevent duplicate notifications when an approval request is retried.

## Patient Wishlist — `/api/patient/wishlist`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/patient/wishlist` | Patient | Return saved doctor IDs and currently approved, non-suspended specialist profiles. |
| POST | `/api/patient/wishlist` | Patient | Toggle a doctor ID in the authenticated patient's wishlist after validating the doctor is available to save. |

Wishlist IDs are stored on the existing patient user document; existing user
records without a wishlist are treated as having an empty list.

## Appointments — `/api/appointments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/appointments` | Patient | Create a booking after checking for an active appointment by doctor, date, and start time; return `409` on a collision. |
| POST | `/api/appointments/book` | Patient | Create a Stripe checkout booking with the same doctor/date/start-time collision rule. |
| GET | `/api/appointments/my-appointments` | Patient | Return the patient's booking history, including statuses for status pills. |
| GET | `/api/appointments/operator-queue` | Operator | Return the operator's queue with patient profile and the latest triage record submitted before each appointment. |
| PATCH | `/api/appointments/:id/status` | Operator | Transition appointment status through `PENDING` → `CONFIRMED` → `IN_PROGRESS` → `COMPLETED`. |
| PATCH | `/api/appointments/:id/attendance` | Operator | Persist `ATTENDED` or `NO_SHOW` for an owned confirmed appointment. |
| PATCH | `/api/appointments/:id/operator-cancel` | Operator | Cancel an unpaid pending or confirmed appointment with no active payment attempt and release its slot capacity atomically. |
| PATCH | `/api/appointments/:id/prescription` | Operator | Issue or update a prescription during an active consultation. |
| PATCH | `/api/appointments/:id/cancel` | Patient | Cancel an unpaid pending booking with no active payment attempt. |

## Payments — `/api/payments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/payments/initiate` | Patient | Initialize a configured payment checkout for the patient's own pending appointment after validating that no other active booking occupies the doctor/date/start time. |
| POST | `/api/payments/stripe` | Patient | Initialize Stripe Checkout for a USD-priced pending appointment. |
| POST | `/api/payments/sslcommerz` | Patient | Initialize SSLCommerz for a BDT-priced pending appointment. |
| GET | `/api/payments/verify` | Patient/Admin | Verify a Stripe session or retrieve the authenticated patient's payment status by transaction ID. |
| POST | `/api/payments/success` | Payment callback | Set `paymentStatus` to `PAID` and booking status to `CONFIRMED`. |
| POST | `/api/payments/fail` | Payment callback | Set payment status to `FAILED`. |
| POST | `/api/payments/cancel` | Payment callback | Handle a user-cancelled payment. |
| GET | `/api/payments/success` | Stripe return | Verify the Stripe Checkout Session and return the user to the success page. |
| GET | `/api/payments/cancel` | Stripe return | Expire the Stripe session and return the user to the cancel page. |

Stripe Checkout returns through `GET /api/payments/success` or
`GET /api/payments/cancel`; the server verifies the session with Stripe before
changing records. SSLCommerz success uses its validation API; failure/cancel
callbacks require a valid provider signature. Payment initiation returns `503`
until credentials and callback URLs for the selected provider are configured.
The client payment return pages use `GET /api/payments/verify` to display the
verified transaction, doctor, amount, and appointment/payment statuses.

## AI Triage — `/api/ai`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/ai/triage` | Patient | Send bounded symptom details to configured Gemini service and return a suggested department with health disclaimers. |

The client `POST /api/ai-assistant` route forwards authenticated triage requests
and appends up to two approved, verified doctors from the recommended department.

## Support Tickets — `/api/support-tickets`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/support-tickets` | Public | Validate and persist a support ticket with an `OPEN` status; returns a ticket reference. A honeypot field is used to reject basic automated submissions. |
| GET | `/api/support/tickets` | Admin | Return support tickets ordered by creation time, newest first. |
| PATCH | `/api/support/tickets/:ticketId/status` | Admin | Set a ticket status to `OPEN`, `IN_PROGRESS`, or `RESOLVED`. |

The public `/api/support-tickets` submission route remains supported. The admin
inbox is available through the `/api/support/tickets` route. Ticket submission
does not send an email. Do not include urgent symptoms or sensitive medical
records; this endpoint is not an emergency service.

## Admin Analytics — `/api/admin`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/admin/profile` | Admin | Return the authenticated administrator's identity, contact details, and persisted platform alert settings. |
| PATCH | `/api/admin/profile` | Admin | Update administrator name, avatar, contact and workplace details, and platform maintenance/alert settings. |
| GET | `/api/admin/analytics` | Admin | Return user, doctor, and appointment totals; paid revenue by currency and gateway; a 12-month revenue trend; consultation distribution by specialty; and top doctors, using MongoDB aggregations. |
| GET | `/api/admin/transactions` | Admin | Return an audit log of all payments. |
| GET | `/api/admin/doctors` | Admin | Search and paginate doctor profiles by name, contact, BMDC number, department, and review status; includes directory metrics. |
| PATCH | `/api/admin/doctors/:id/verify` | Admin | Approve a doctor (and notify them) or reject the application with an audit reason. |
| PATCH | `/api/admin/doctors/:id/verified-badge` | Admin | Enable or disable an approved doctor's public verified badge. |
| PATCH | `/api/admin/doctors/:id/suspension` | Admin | Suspend or reactivate doctor access. |
| GET | `/api/admin/users` | Admin | Search and paginate users by name, email, phone number, and role. |
| PATCH | `/api/admin/users/:id/role` | Admin | Update a user's role to `PATIENT`, `OPERATOR`, or `ADMIN`. |

## Operator Analytics — `/api/analytics/operator`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/analytics/operator?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` | Operator | Return the authenticated operator's appointment volume, paid revenue, existing patient rating aggregate, consultation trends, mode split, slot efficiency, payout estimates, retention, and five latest transactions. Core revenue, volume trends, and rating metrics are computed by one MongoDB aggregation pipeline. `/api/operator-analytics` remains a compatibility alias. |

## Implementation Requirements

- Validate every `req.body` and `req.query` with Zod before processing.
- Apply strict role-based authorization through middleware such as
  `requireRole(['ADMIN', 'OPERATOR', 'PATIENT'])`, with each route limited to
  its permitted roles.
- Handle `401`, `403`, `404`, and `500` responses gracefully; errors must not
  crash Express.
- Appointment cancellations use MongoDB transactions to keep appointment status
  and slot capacity consistent; deploy MongoDB as a replica set.
- Keep routes, controllers, and models in modular subfolders under
  `healthgrid360_server/src/`.

## Modular Backend Architecture

This is the required target architecture for Express.js, Mongoose, and
TypeScript backend implementation. Every feature must be isolated under
`healthgrid360_server/src/app/modules/`.

```text
healthgrid360_server/
└── src/
    ├── app/
    │   ├── config/                 # Environment and database configuration
    │   ├── middlewares/            # Auth, roleCheck, validateRequest, globalErrorHandler
    │   ├── utils/                  # catchAsync, sendResponse, AppError
    │   ├── routes/
    │   │   └── index.ts            # Centralized application router
    │   └── modules/
    │       ├── auth/
    │       │   └── auth.{interface,model,validation,controller,service,route}.ts
    │       ├── user/
    │       │   └── user.{interface,model,validation,controller,service,route}.ts
    │       ├── doctor/
    │       │   └── doctor.{interface,model,validation,controller,service,route}.ts
    │       ├── slot/
    │       │   └── slot.{interface,model,validation,controller,service,route}.ts
    │       ├── appointment/
    │       │   └── appointment.{interface,model,validation,controller,service,route}.ts
    │       ├── department/
    │       │   └── department.{interface,model,validation,controller,service,route}.ts
    │       ├── payment/
    │       │   ├── payment.{interface,model,validation,controller,service,route}.ts
    │       │   └── sslcommerz.config.ts
    │       ├── ai/
    │       │   └── ai.{interface,model,validation,controller,service,route}.ts
    │       └── admin/
    │           └── admin.{interface,model,validation,controller,service,route}.ts
    ├── app.ts                      # Express app and global middleware
    └── server.ts                   # Database connection and server listener
```

### Modular Responsibilities

1. **Routes (`*.route.ts`)** define endpoints, apply Zod
   `validateRequest()` middleware, and attach authentication and role guards
   such as `authGuard('ADMIN', 'OPERATOR')`.
2. **Controllers (`*.controller.ts`)** adapt HTTP requests and responses,
   wrapping async handlers with `catchAsync`. They do not contain business
   logic or direct database queries.
3. **Services (`*.service.ts`)** own business logic, Mongoose queries,
   aggregations, collision checks, and third-party integrations.
4. **Models (`*.model.ts`)** define Mongoose schemas, indexes, and interfaces.
5. **Validations (`*.validation.ts`)** define Zod schemas for request bodies,
   route params, and query strings.

The route matrix records the implemented API contract and its modular
architecture. Payment and AI integrations require their provider credentials
and callback configuration; the server returns an explicit service error when
they are missing.

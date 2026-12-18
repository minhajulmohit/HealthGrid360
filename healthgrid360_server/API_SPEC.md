# HealthGrid 360 API Specification

This document records the requested Express.js API contract for the HealthGrid
360 healthcare platform. The product may also be referred to as CareSync.
This is a specification only; it does not imply that these routes are
implemented.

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
- Store browser-safe configuration in
  `healthgrid360_client/.env.local`; expose only intentionally public
  `NEXT_PUBLIC_*` values.
- Store `MONGODB_URI`, `BETTER_AUTH_SECRET`, `PORT`, payment credentials, and
  all other secrets in `healthgrid360_server/.env`. Never copy secret values
  into source or documentation.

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
`doctor`, `slot`, `appointment`, `department`, `payment`, `ai`, and `admin`.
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

## Doctors — `/api/doctors`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/doctors` | Public | Search doctors by department, fee range, location, and rating; paginate with `skip` and `limit`. |
| GET | `/api/doctors/top-rated` | Public | Return top-rated verified doctors for the home page. |
| GET | `/api/doctors/:id` | Public | Return a doctor profile and available slots. |
| POST | `/api/doctors` | Admin or Operator | Create a doctor profile. |
| PATCH | `/api/doctors/:id/verify` | Admin | Toggle a doctor's BMDC verification badge. |

## Departments — `/api/departments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/departments` | Public | Return at least eight medical specialties with doctor counts. |
| POST | `/api/departments` | Admin | Add a medical specialty. |

## Appointment Slots — `/api/slots`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/slots/doctor/:doctorId` | Public | Return active, collision-free slots for a doctor. |
| POST | `/api/slots` | Operator or Doctor | Create appointment slots with collision prevention. |
| DELETE | `/api/slots/:id` | Operator or Doctor | Remove a slot. |

## Appointments — `/api/appointments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/appointments` | Patient | Create a booking after checking for double-booking. |
| GET | `/api/appointments/my-appointments` | Patient | Return the patient's booking history, including statuses for status pills. |
| GET | `/api/appointments/operator-queue` | Operator or Doctor | Return the patient consultation queue. |
| PATCH | `/api/appointments/:id/status` | Operator | Transition appointment status through `PENDING` → `CONFIRMED` → `COMPLETED`. |
| PATCH | `/api/appointments/:id/cancel` | Patient | Cancel a pending booking. |

## Payments — `/api/payments`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/payments/initiate` | Authenticated | Initialize an SSLCommerz or Stripe sandbox payment. |
| POST | `/api/payments/success` | Payment callback | Set `paymentStatus` to `PAID` and booking status to `CONFIRMED`. |
| POST | `/api/payments/fail` | Payment callback | Set payment status to `FAILED`. |
| POST | `/api/payments/cancel` | Payment callback | Handle a user-cancelled payment. |

## AI Triage — `/api/ai`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/ai/triage` | Authenticated | Send patient symptoms to the Gemini SDK and return a suggested department with a health disclaimer. |

## Admin Analytics — `/api/admin`

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/admin/analytics` | Admin | Use a MongoDB aggregation pipeline (`$match`, `$group`, `$project`) for revenue and doctor-performance analytics. |
| GET | `/api/admin/transactions` | Admin | Return an audit log of all payments. |

## Implementation Requirements

- Validate every `req.body` and `req.query` with Zod before processing.
- Apply strict role-based authorization through middleware such as
  `requireRole(['ADMIN', 'OPERATOR', 'PATIENT'])`, with each route limited to
  its permitted roles.
- Handle `401`, `403`, `404`, and `500` responses gracefully; errors must not
  crash Express.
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

The route matrix and architecture above are specifications; backend modules
have not yet been generated.

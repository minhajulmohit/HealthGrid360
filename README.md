# HealthGrid360

## Technology

- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend: Node.js, Express, MongoDB, Mongoose

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `healthgrid360_server/.env`:

   ```env
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/healthgrid360
   CLIENT_URL=http://localhost:3000
   ```

3. Start both applications in separate terminals:

   ```bash
   npm run dev:client
   npm run dev:server
   ```

## URLs

- Frontend: http://localhost:3000
- API health: http://localhost:5000/api/health

## Vercel deployment

Configure the frontend Vercel project with:

- `NEXT_PUBLIC_API_URL=https://healthgrid360server.vercel.app`
- `BETTER_AUTH_URL=https://<frontend-production-domain>`
- `BETTER_AUTH_SECRET=<stable-random-secret>`
- `MONGODB_URI=<same-database-connection-string-as-the-backend>`
- `MONGODB_DATABASE=HealthGrid360`

Configure the backend Vercel project with `CLIENT_URL` and `BETTER_AUTH_URL`
both set to the frontend production origin, and use the same MongoDB connection
string/database as the frontend. Better Auth runs in the frontend's
`/api/auth` route; its client uses the current site origin, not the backend API
origin. Redeploy both projects after changing environment variables.

Configure the backend Vercel project with Stripe:

- `STRIPE_SECRET_KEY=<live-or-test-secret-key>`
- `STRIPE_WEBHOOK_SECRET=<webhook-signing-secret>`
- `STRIPE_SUCCESS_URL=https://<frontend-production-domain>/payment/success`
- `STRIPE_CANCEL_URL=https://<frontend-production-domain>/payment/cancel`

`STRIPE_SUCCESS_URL` and `STRIPE_CANCEL_URL` may be omitted when `CLIENT_URL`
already points to the frontend production origin. In that case the server
automatically uses `/payment/success` and `/payment/cancel`.

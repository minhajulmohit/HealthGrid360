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

- Set `NEXT_PUBLIC_API_URL` in the frontend project's Vercel environment to
  `https://healthgrid360server.vercel.app`.
- Set `CLIENT_URL` in the backend project's Vercel environment to the deployed
  frontend origin so browser API requests pass CORS checks.
- Redeploy the frontend after changing its environment variables.

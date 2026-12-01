# Integration: Expense Tracker (Frontend + New PostgreSQL Backend)

## How this modifies your project
- Adds **server/** (Express + PostgreSQL + JWT) per your setup guide
- Adds **schema.sql** at repo root
- Frontend now has **src/lib/api.ts** and **src/lib/auth.ts** (API-based auth)
- `expensee/package.json` scripts updated to run **both** frontend & backend with `pnpm run dev`

## Run
```bash
# 1) PostgreSQL ready (create db, user, run schema)
cd expensee
pnpm run db:setup  # or: psql -U root -h localhost -d expense_tracker -f ../schema.sql

# 2) Server env
cd ../server && cp .env.example .env

# 3) Start both
cd ../expensee
pnpm install
pnpm run dev
```

Backend: http://localhost:3001/api  
Frontend: http://localhost:5173

## Social sign-in

1. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `AUTH_APP_ORIGIN` on the API server. Use the frontend's exact origin, including its port locally.
2. Enable Google, Azure (Microsoft), X (OAuth 2.0), and Facebook in Supabase Authentication → Providers. Enter each provider application's credentials there. For Outlook addresses, allow personal Microsoft accounts in the Azure application registration.
3. In each provider console, register the OAuth callback shown by Supabase, typically `https://<project-ref>.supabase.co/auth/v1/callback`. In Supabase Authentication → URL Configuration, allow the app return URL `https://<frontend-host>/?social=callback` (locally `http://localhost:5173/?social=callback`).
4. Restart or redeploy the API. The sign-in page enables each provider reported as active by Supabase. The first successful sign-in creates a tracker account. Returning users keep the same tracker ID. Existing password users whose email matches use their original sign-in method.

Provider setup guides cover consent screens, callback registration, and Microsoft's optional email-verification claim (`xms_edov`). [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Microsoft](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure) · [X](https://supabase.com/docs/guides/auth/social-sign-in/auth-twitter) · [Facebook](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook)

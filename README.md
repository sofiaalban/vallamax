# Vallamax

Management app for an outdoor advertising company in Pasto: customers, suppliers, billboards, rentals, quotes, contracts, invoices, payables, taxes and reminders in Google Calendar.

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Supabase, Vercel. The interface is in Spanish. Table and column names are also in Spanish, because they match what the staff sees.

## 1. Set up Supabase

1. Create a project at supabase.com. Choose the region closest to Colombia and save the database password.
2. **Close public sign-up first.** Under Authentication, in the sign-in settings, turn off "Allow new users to sign up". Only an admin should create accounts.
3. Open the SQL Editor. Paste and run the four files in `supabase/migrations`, **in order**. Each one must end with "Success".
4. Under Authentication > Users, choose Add user, with your email, a password and "Auto Confirm User". **The first user becomes the administrator**, so create yours before anyone else's. Create the rest from the app, in Configuración > Usuarios.
5. Under Settings > API Keys, copy the publishable key and the secret key. You also need the project URL.

Optional: run `supabase/datos-demo.sql` to load fictional data. Use it only in a test project.

## 2. Run it on your computer

You need Node.js 22 or later.

```bash
npm install
cp .env.example .env.local    # then fill it in
npm run dev                   # http://localhost:3000
```

Once you sign in, go to **Configuración** and fill in the company data, print price per m², installation price and tax rates. Rates start at 0 because the accountant must confirm them.

| Command | What it does |
|---|---|
| `npm test` | Runs the real SQL on an in-memory PostgreSQL and tests the business rules |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style |
| `npm run build` | Production build |

## 3. Connect Google Calendar

In Google Cloud Console, create a project and enable the **Google Calendar API** (APIs & Services > Library). Then choose one option.

### Option A: OAuth 2.0

An admin presses "Conectar Google Calendar" and the events go to that account.

1. In Google Auth Platform, fill in the app name and contact email. Choose the External audience, or Internal if the company has Google Workspace.
2. Under Data Access, add the scope `https://www.googleapis.com/auth/calendar.events`.
3. Under Clients, create a **Web application** client. Add these redirect URIs, exactly as written:
   - `http://localhost:3000/api/google/callback`
   - `https://YOUR-DOMAIN/api/google/callback`
4. Copy the ID and secret to `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. **Publish the app** (Audience > Publish app). In "Testing" status with an External audience, Google expires the permission after 7 days and the sync stops. If you connected before publishing, connect again afterwards. Google may show an "unverified app" warning, because calendar access is a sensitive scope.
6. In Vallamax, go to Configuración > Google Calendar > Conectar.

### Option B: service account

There is no connect button and no 7-day limit, but you must guard a key file. Some organizations block these keys.

1. Under IAM & Admin > Service Accounts, create an account and a JSON key.
2. In Google Calendar, create a "Vallamax" calendar. Share it with the service account's email, with permission to **make changes to events**.
3. Set `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_KEY` and `GOOGLE_CALENDAR_ID` (in the calendar's settings, under "Integrate calendar").

## 4. Deploy on Vercel

1. Push the code to a private GitHub repository. `.env.local` is already ignored; check that it is not in the commit.
2. In Vercel, import the repository. It detects Next.js by itself.
3. Add the variables from `.env.example`. `APP_URL` must be the final address, for example `https://vallamax.vercel.app`. Mark the secret ones as sensitive.
4. Deploy, then add the production redirect URI in Google.
5. Check the daily job under Settings > Cron Jobs. It runs at 11:00 UTC, which is 6:00 a.m. in Pasto. To test it:

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-DOMAIN/api/cron/recordatorios
# {"estado":"ok","sincronizados":3,"fallidos":0}
```

Environment variables apply only to new deployments. After changing one, redeploy.

Before using real data, check the plans. Vercel's free plan runs scheduled jobs once a day at most, and its precision is one hour. Supabase's free plan pauses inactive projects and does not include automatic backups.

## How it is organized

```
proxy.ts                    Refreshes the session and sends visitors to /login
app/
  (panel)/                  Screens with the menu. One folder per module
  (panel)/[entidad]/        Generic "edit" page for simple records
  imprimir/                 Quote, contract, invoice and report, ready for PDF
  api/cron/recordatorios/   Daily job
  api/google/               OAuth: start and return
  api/informes/             CSV export
components/                 Shared interface. editores.tsx has the quote and contract forms
lib/
  acciones/                 Server Actions: everything that writes data
  supabase/servidor.ts      Client that acts as the user (RLS applies)
  supabase/admin.ts         Client with the secret key (RLS does not apply)
  entidades.ts, campos.ts   One field list drives each form and its validation
  google/                   Encryption, Calendar API and synchronization
  informes.ts               The nine reports
supabase/migrations/        Tables, business rules, reminders, security
tests/                      Database, logic and Google sync tests
```

## Key decisions

**States are calculated, not stored.** Whether an invoice is overdue or a billboard is rented depends on today's date. A stored state would be wrong until some job updated it. The `v_*` views calculate it on every query.

**Operations with several steps live in PostgreSQL functions.** Creating a contract writes the contract, its rentals and its invoices. Inside one function, either everything is saved or nothing is.

**The database refuses double bookings.** An exclusion constraint on `alquileres` rejects overlapping dates for the same billboard, even if two people save at the same moment.

**Invoices are born as `programada`.** A 3-month monthly contract creates 3 invoices, but future ones do not count as receivables until someone issues them. `programada` and `anulada` are additions to the four states in the original brief.

**Permissions are enforced by RLS.** The interface hides buttons for convenience. The database is what actually blocks.

| | admin | operador | contabilidad |
|---|---|---|---|
| Customers and suppliers | edits | edits | edits |
| Billboards, vehicles, quotes, contracts | edits | edits | reads |
| Invoices, payments, payables, taxes | edits | reads | edits |
| Supplier bank accounts | edits | no access | edits |
| Delete records, cancel contracts, users | yes | no | no |

**Reminders are recalculated, not scheduled one by one.** `refrescar_recordatorios()` compares what should exist with what exists. It runs after every change, on opening the reminder center, and daily. Running it twice changes nothing.

**A retry cannot duplicate events.** The event id in Google is the reminder's own id. If Google fails, the app retries on the spot, then after 5, 10, 20 minutes and so on, up to 8 times. Retries run on the next change in the app or the next daily job, whichever comes first.

## What it does not do

- **It does not issue electronic invoices to the DIAN.** It records and controls invoices; the legal document comes from your e-invoicing provider. Type that provider's number when issuing.
- **Tax rates and contract clauses are starting points.** The accountant must confirm the rates and a lawyer the clauses.
- **It does not store files.** Payment proofs are kept as a reference and a note.
- **Rentals are in whole months.**

## Undoing the database

The migrations only create new objects. In a project with no real data, the simplest rollback is to delete the project and create another. With real data, export a backup first (`supabase db dump`) and write a new migration for each change; do not edit the ones already applied.

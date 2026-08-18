# Marinduque Inventory — deployable web app

A real, multi-branch inventory system: React + Tailwind frontend, Postgres
(Supabase) backend, live cross-branch sync. This replaces the Excel/VBA
admin system while keeping the same business rules (SKU format, branch
list, sale/transfer/restock/defective/office-use/give-away transaction
types).

## Deploy it in ~10 minutes (no coding required)

### 1. Create the database (Supabase — free tier)

1. Go to [supabase.com](https://supabase.com) → New project. Pick any
   name/password, wait ~2 minutes for it to provision.
2. Open the **SQL editor** → paste the contents of `schema.sql` → **Run**.
3. Paste the contents of `seed.sql` → **Run**. This creates your 8 branches
   and a starter product catalog you can edit later from the app itself.
4. Go to **Project Settings → API**. Copy the **Project URL** and the
   **anon public key** — you'll need both in step 3.

### 2. Get the code running

If you're comfortable with a terminal:

```bash
npm install
cp .env.example .env
# edit .env, paste in your Project URL and anon key
npm run dev        # test locally at http://localhost:5173
```

If you're not comfortable with a terminal, skip straight to step 3 —
Vercel can build it for you without running anything locally.

### 3. Put it on the internet (Vercel — free tier)

1. Push this folder to a new GitHub repository (GitHub's "upload files"
   button works fine, no git commands needed).
2. Go to [vercel.com](https://vercel.com) → New Project → import that repo.
3. Vercel auto-detects Vite. Before deploying, add two **Environment
   Variables** (same values as your `.env`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Click **Deploy**. In about a minute you'll get a real URL like
   `marinduque-inventory.vercel.app` — that's your live website.

Every branch opens that same URL. Any sale, transfer, or restock one
branch records appears on every other branch's screen within about a
second, via Supabase's real-time subscription — this is the piece your
Excel system couldn't do.

## What's real here vs. what's still a decision for you

- **Real**: the schema, the trigger that keeps stock correct, the RLS
  write restriction (a branch can only insert its own transactions), the
  live subscription, and every screen (dashboard, inventory, sales,
  transfer, adjustments, activity log).
- **Not yet added**: user login (Supabase Auth — a few hours of work,
  the RLS policy in `schema.sql` already expects a `users` table with
  `branch_id`), and migrating your actual historical Excel data instead
  of the sample seed data.

## Project structure

```
src/
  App.jsx            — all screens and business logic
  supabaseClient.js   — Supabase connection
  main.jsx, index.css — app bootstrap
schema.sql            — database tables, trigger, RLS
seed.sql              — starter branches + products
.env.example           — copy to .env with your Supabase values
```

## Next steps worth doing

1. Add Supabase Auth so each staff member logs in as their branch.
2. Migrate real product/stock data out of your `.xlsm` files (I can write
   that script against this schema whenever you're ready).
3. Add the remaining VBA screens you rely on (print layouts, calendar
   date-range filters, dashboards for defective/out-of-stock monitoring).

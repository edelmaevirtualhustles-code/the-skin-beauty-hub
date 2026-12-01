# Supabase setup

Project URL: `https://fpgynwkovhhrjokclhja.supabase.co`

Do these once in the Supabase dashboard. Nothing here needs a password or a
secret key to be shared with anyone.

## 1. Create the database tables

Pick one:

- **Dashboard:** open SQL Editor and run each file in
  `supabase/migrations/` in name order: first
  `20261129000000_auth_onboarding.sql`, then
  `20261129100000_brand_invoices.sql` (brand settings, the private
  `business-logos` storage bucket and its policies, invoices and purchases),
  then `20261129200000_bookings_weekly_actions.sql` (booking check-ins and
  weekly actions), then `20261129300000_weekly_email.sql` (the Monday email:
  the owner's on/off setting, the `nudge_sends` log and the
  `weekly_nudge_recipients` function, which only the service role can call),
  then `20261130100000_events_phase1.sql` (Events & Community: the
  "offers injectable treatments" answer, the 12 shared event templates,
  events, campaign kit pieces with review and approval, shared team tasks,
  and the daily cap on AI rewrites), then
  `20261201100000_carousels_instagram_tools.sql` (the carousel editor and the
  Instagram writing tools: the Instagram handle and voice profile on the
  business profile, carousels and their slides with owner approval, the
  private `carousel-images` photo bucket, and saved Instagram drafts).
- **Supabase CLI:** `npx supabase login`, then
  `npx supabase link --project-ref fpgynwkovhhrjokclhja`, then `npx supabase db push`.

This creates `businesses`, `members` and `business_profile`, turns on Row Level
Security for all three, and adds the `complete_onboarding` function the app
calls at the end of setup. Run it once; later migrations go in the same folder.

## 2. Email sign in

Authentication → Sign In / Providers → Email:

- Email provider: on.
- Confirm email: on (recommended). New accounts get a confirmation link and
  the app shows a "Check your email" screen with a Resend button. If you turn
  it off, sign up goes straight to onboarding.
- Minimum password length: 8 (the app asks for 8 with a letter and a number).

## 3. Redirect URLs

Authentication → URL Configuration:

- **Site URL:** your Netlify production address, for example
  `https://skinbeautyhub.netlify.app` (or your custom domain).
- **Redirect URLs** (add each):
  - `https://skinbeautyhub.netlify.app/**`
  - `https://deploy-preview-*--skinbeautyhub.netlify.app/**` (Netlify previews)
  - `http://localhost:8081/**` (local development)
  - `skinbeautyhub://**` (the native apps, later)

Replace `skinbeautyhub` with your real Netlify site name. Without these,
confirmation and password reset links fail on that address.

## 4. Keys

Project Settings → API Keys. Copy the **anon / publishable** key into Netlify
(see the README). It is safe in the browser because Row Level Security
protects every table. The **service role / secret** key must never go in the
app, the repo or chat; later Netlify Functions read it from Netlify's
environment settings only. The Monday email function
(`netlify/functions/weekly-nudge.mts`) is the first one that needs it: set it
in Netlify as `SUPABASE_SERVICE_ROLE_KEY`.

## How access works

- Every row belongs to a business (`business_id`).
- `members` says who can see a business and their role: owner,
  front_of_house, integrator or va.
- Members can read their own business, team and profile. Only owners can
  edit the business and profile. Nobody can read another business's rows.
- Businesses are created only by `complete_onboarding`, which makes the
  business, the owner membership and the profile in one transaction.
- Team invitations and role changes arrive with team delegation (phase 9).

`npm run test:db` checks all of this against a real Postgres engine.

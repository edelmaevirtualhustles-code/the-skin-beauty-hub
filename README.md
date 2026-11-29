# The Skin & Beauty Hub

Plan. Create. Implement. Grow. A marketing workspace for skin and beauty
businesses, by Virtual Hustles.

One Expo (React Native + TypeScript) codebase for web, PWA, iOS and Android.
Supabase provides sign in and the database; the web app is hosted on Netlify.

## What's built so far

- **Phase 1, sign in and onboarding:** email and password sign up (with email
  confirmation and resend), sign in, forgot and reset password, sign out, and a
  five-step business setup (name and country, business type, solo or team,
  services and prices with booking link, brand voice). The answers are saved in
  one transaction and shown on Home.
- **Phase 2, design system:** burgundy and white tokens, Libre Baskerville and
  Poppins, accessible components, and a live reference page at `/design-system`.
- **Brand settings** (`/settings`): business logo upload (PNG, JPG or WebP, up
  to 2 MB, stored privately), font style (Elegant or Modern), tax name and
  rate, address and business number. Owners edit; other roles view.
- **Home built around bookings:** the headline is bookings from campaigns
  this month, with a one-tap check-in, a trackable booking link (UTM-tagged
  per campaign), and this week's three actions that anyone can tick off and
  the owner can assign to a role.
- **Branded post designs** (`/designs`): five post and story designs from the
  member's service, price, offer, logo, colour and font style, with a "why
  this is yours" note. Download as PNG or as SVG for Canva (web).
- **Simple pricing** (`/plan` and sign up): $49 a week (about $212 a month)
  or $179 a month, $149 onboarding, cancel any time, no contract, no add-ons,
  start today with the cohort activation as a bonus. Prices live in
  `src/lib/plans.ts`. Online billing is not switched on yet.
- **Invoices and purchases** (`/invoices`, under More on Home): invoices for services and
  products with the business logo, an accent colour and font style, discounts,
  tax-inclusive totals, automatic numbering (INV-0001), payment recording with
  method, mark unpaid, edit, duplicate and share as text. Owners also record
  purchases (stock, equipment and other costs) and mark them paid.

Not built yet: invoice PDF download and emailing invoices from the app, the service worker and install prompt, the sidebar and bottom
navigation, and phases 3 onward. Nothing in the app pretends to do these.

## Run it locally

```bash
npm install
cp .env.example .env   # then paste the Supabase anon key into .env
npm run web            # opens http://localhost:8081
```

## Checks

```bash
npm run typecheck
npm run lint
npm test            # unit, component, screen and colour-contrast tests
npm run test:db     # migrations and Row Level Security, on an in-process Postgres
npm run build:web   # static site in dist/
npm run test:e2e    # browser test of dist/: phone and desktop, axe WCAG AA, CSP
```

CI runs all of these on every pull request.

## Deploy on Netlify

1. In Netlify, add a site from this GitHub repo. `netlify.toml` already sets
   the build command (`npx expo export --platform web`), the `dist` folder,
   Node 22, the SPA fallback and the security headers.
2. Site configuration → Environment variables:
   - `EXPO_PUBLIC_SUPABASE_URL` = `https://fpgynwkovhhrjokclhja.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` = the anon / publishable key from
     Supabase → Project Settings → API Keys
3. Deploy, then finish [docs/supabase-setup.md](docs/supabase-setup.md)
   (run the migration and add the Netlify URLs to Supabase's redirect list).

If the two variables are missing, the deployed site shows a "Setup needed"
page instead of a broken sign in.

Secret keys (Supabase service role, Anthropic, Stripe) are only ever set in
the Netlify or Supabase dashboards, never in this repo and never with an
`EXPO_PUBLIC_` prefix.

## Project layout

```
src/app/            routes (Expo Router): sign-in, sign-up, forgot-password,
                    reset-password, auth/callback, onboarding, home, design-system
src/components/ui/  design system components
src/theme/          tokens (theme.ts) and contrast checks
src/lib/            Supabase client, auth state, validation, onboarding data
supabase/           SQL migrations and RLS tests
netlify.toml        build, redirects and security headers
docs/               setup and design system guides
```

## Security notes

- Web: session tokens are kept in memory only, never in localStorage, so a
  page reload signs you out. Native: tokens are stored in the iOS Keychain or
  Android Keystore.
- Email links use the PKCE flow. The short-lived code verifier is the only
  thing written to browser storage, and Supabase deletes it once used.
- Every table has Row Level Security; see `docs/supabase-setup.md`.

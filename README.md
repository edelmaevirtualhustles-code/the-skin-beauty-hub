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
- **Simple pricing** (`/plan` and sign up): $149 one-time setup, then $59 a
  week (about $256 a month). Cancel any time, no contract, no add-ons, start
  today with the cohort activation as a bonus. Founding members keep their
  price and bonuses for as long as they stay. Prices live in
  `src/lib/plans.ts`. Online billing is not switched on yet.
- **Help and support** (`/plan`): admin@virtualhustles.com, replies within
  24 to 48 hours.
- **Monday email** (`netlify/functions/weekly-nudge.mts`): every Sunday 21:00
  UTC (Monday morning in Australia and New Zealand) each owner gets this
  week's 3 actions, last week's bookings from campaigns and a ready-to-send
  message for a lapsed client with a tracked booking link. Sent with Resend
  from admin@virtualhustles.com, never twice in one week, and owners can
  switch it off in Brand settings.
- **Events & Community, phase 1** (`/events`, from Home): a quarterly
  planner that suggests one event per quarter for the business's country
  (seasons follow the hemisphere) and type, from 12 templates. Creating an
  event writes a 19-piece campaign kit (announcement to feedback form) with
  tracked booking links, grouped before, on and after the day. Every piece
  can be copied, edited, rewritten from the event details, approved by the
  owner (blocked while it mentions injectables, guarantees or other risky
  claims), and assigned to a team role as a task anyone can tick off. Copy all
  and export as text. Duplicate an event to a new date, mark it completed,
  archive and restore. Onboarding asks whether the business offers injectable
  treatments (changeable in Brand settings); campaigns never promote them.
- **AI rewrites** (`netlify/functions/ai-generate.mts`): owners and
  marketing integrators can ask Claude to rewrite one kit piece in the
  business's voice, up to 40 a day per business. The safeguards are in the
  instructions and checked again on the result, and the rewrite is a draft
  that a person reads and saves. The button only appears once
  `ANTHROPIC_API_KEY` is set in Netlify.
- **Carousel editor** (`/carousels`, from Home): start from the 8-slide
  recipe in the brand guide (burgundy cover, why-this-matters stat, four
  steps, proof, call to action) or have AI write it. Edit every slide's label,
  number, hook or headline, text, background and photo (stored privately per
  business, with a description for screen readers), reorder, duplicate,
  delete and add slides (2 to 10), and pick the brand colour. Live 1080 by
  1350 previews with the logo, the @handle and a slide counter. Text in
  [square brackets] and risky claims block approval; only the owner approves,
  and any later change sends it back to draft. Download all slides as PNG or
  JPEG, or one as SVG for Canva, and copy the caption with its "before more"
  preview and checks.
- **Instagram tools** (`/instagram`, from Home): a voice profile (handle, up
  to three of the member's own captions, and a guide drafted from them) that
  every writing tool reads; a hook scorer, a caption check and a bio check
  that work without AI; and, once `ANTHROPIC_API_KEY` is set, reel scripts
  (with each hook scored), captions, "sound human" rewrites, a week plan, bio
  rewrites, comment replies and a monthly review. Results can be copied and
  saved as drafts. Nothing is posted to Instagram from the app yet: the
  Instagram connection waits for the Meta app and App Review.
- **Invoices and purchases** (`/invoices`, under More on Home): invoices for services and
  products with the business logo, an accent colour and font style, discounts,
  tax-inclusive totals, automatic numbering (INV-0001), payment recording with
  method, mark unpaid, edit, duplicate and share as text. Owners also record
  purchases (stock, equipment and other costs) and mark them paid.

- **App shell**: as in the prototype, a Deep Burgundy sidebar from 1024px
  wide (grouped Home, Plan and Create, with Invoices, Settings and Your Plan
  and Help pinned at the bottom) and five bottom tabs on phones (Home, Plan,
  Create, Money, More), with `/create` and `/more` pages. Only built pages are
  listed; modules join `src/lib/nav.ts` as they ship.
- **Install on a phone (PWA)**: `public/manifest.webmanifest`, branded icons
  in `public/icons/` and a `public/index.html` template with the iPhone tags.
  iPhone: Safari, Share, Add to Home Screen. Android: Chrome, menu, Install app.

Not built yet: invoice PDF download and emailing invoices from the app, a
service worker (offline use), and phases 3 onward. Nothing in the app
pretends to do these.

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

4. For the Monday email, first verify `virtualhustles.com` in Resend
   (Domains → Add domain, then add the DNS records it shows at your domain
   registrar). Then add these in Netlify, marked as secret:
   - `RESEND_API_KEY` = a Resend API key with sending access
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase → Project Settings → API Keys →
     service role / secret
   - `APP_URL` = your site address, for example `https://skinbeautyhub.netlify.app`
   - `NUDGE_FROM` (optional) to change the sender name
   Without them the function logs which variable is missing and sends nothing.
   You can run it once by hand from Netlify → Functions → weekly-nudge.

5. For AI rewrites in the campaign kit, add `ANTHROPIC_API_KEY` in Netlify,
   marked as secret (from console.anthropic.com → API Keys). The same key
   turns on the AI carousel writer and the AI Instagram tools. The function
   uses the Supabase URL and anon key you already set. For the iOS and
   Android apps, also set `EXPO_PUBLIC_APP_URL` to your site address.

If the two variables are missing, the deployed site shows a "Setup needed"
page instead of a broken sign in.

Secret keys (Supabase service role, Resend, Anthropic, Stripe) are only ever set in
the Netlify or Supabase dashboards, never in this repo and never with an
`EXPO_PUBLIC_` prefix.

## Project layout

```
src/app/            routes (Expo Router): sign-in, sign-up, forgot-password,
                    reset-password, auth/callback, onboarding, home, events,
                    carousels, instagram, invoices, design-system
src/components/ui/  design system components
src/theme/          tokens (theme.ts) and contrast checks
src/lib/            Supabase client, auth state, validation, onboarding data
supabase/           SQL migrations and RLS tests
netlify/            functions (the Monday email, AI rewrites) and their helpers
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

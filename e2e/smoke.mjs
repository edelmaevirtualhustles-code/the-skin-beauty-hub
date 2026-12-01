// Browser smoke test of the built web app (npm run build:web first).
// Supabase is mocked at the network layer, so no real project or key is needed.
// Run: npm run test:e2e
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = 'http://localhost:4173';
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'edel@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };

let failures = 0;
// Earlier stack screens stay mounted but hidden and inert, so only match visible fields.
const field = (page, label) => page.getByLabel(label, { exact: true }).filter({ visible: true });
function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok    ' : 'FAIL  '} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

async function axe(page, label) {
  // evaluate() runs outside the page CSP, which (correctly) blocks inline scripts.
  await page.evaluate(axeSource);
  const result = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.length} node(s) e.g. ${v.nodes[0]?.html?.slice(0, 120)}`);
  });
  check(`axe WCAG AA on ${label}`, result.length === 0, result.join(' | '));
}

const server = await serve();
// In CI run `npx playwright install chromium` first; PW_CHROMIUM_PATH points at a preinstalled browser.
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const results = { onboarded: false };

for (const viewport of [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 900 }]) {
  results.onboarded = false;
  results.invoice = null;
  results.checkins = [];
  results.actions = ['Post this week’s campaign post', 'Send one message to a client you haven’t seen in a while', 'Check in: how many bookings came from your marketing?'].map(
    (title, position) => ({ id: `a${position}`, position, title, assignee: null, done: false }),
  );
  results.fontStyle = null;
  results.events = [];
  results.assets = [];
  results.tasks = [];
  results.carousel = null;
  results.slides = [];
  results.drafts = [];
  results.voice = null;
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  await page.route('https://fpgynwkovhhrjokclhja.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/auth/v1/signup') return json({ ...USER, identities: [{}], confirmation_sent_at: new Date().toISOString() });
    if (url.pathname === '/auth/v1/token') {
      const body = req.postDataJSON();
      if (body.password !== 'glowing1') return json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
      return json({ access_token: 'header.eyJzdWIiOiIxIn0.sig', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: USER });
    }
    if (url.pathname === '/auth/v1/user') return json(USER);
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (url.pathname === '/rest/v1/members')
      return json(results.onboarded ? [{ role: 'owner', businesses: { id: 'b1', name: 'Glow Studio', country: 'NZ', business_type: 'solo_therapist', workspace_mode: 'solo', business_profile: { font_style: results.fontStyle ?? 'elegant', logo_path: null } } }] : []);
    if (url.pathname === '/rest/v1/rpc/complete_onboarding') {
      results.payload = req.postDataJSON();
      results.onboarded = true;
      return json('b1');
    }
    if (url.pathname === '/rest/v1/business_profile') {
      if (req.method() === 'PATCH') {
        results.brand = req.postDataJSON();
        results.fontStyle = results.brand.font_style;
        return route.fulfill({ status: 204 });
      }
      const row = { business_id: 'b1', currency: 'NZD', services: [{ name: 'Facial', price: 120 }], booking_link: null, brand_voice: ['warm', 'calm', 'expert'], sample_post: null, font_style: results.fontStyle ?? 'elegant', logo_path: null, address: null, business_number: null, tax_name: 'GST', tax_rate: '15' };
      return json((req.headers().accept ?? '').includes('vnd.pgrst.object') ? row : [row]);
    }
    if (url.pathname === '/rest/v1/rpc/save_invoice') {
      const body = req.postDataJSON();
      results.invoice = {
        id: 'inv1', business_id: 'b1', number: 'INV-0001', ...body.p_invoice, paid_on: null, payment_method: null,
        currency: 'NZD', tax_name: 'GST', tax_rate: '15',
        invoice_items: body.p_items.map((l, position) => ({ ...l, position })),
      };
      return json('inv1');
    }
    if (url.pathname === '/rest/v1/invoices') {
      if (req.method() === 'PATCH') {
        Object.assign(results.invoice, req.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      const rows = results.invoice ? [results.invoice] : [];
      return json((req.headers().accept ?? '').includes('vnd.pgrst.object') ? (rows[0] ?? null) : rows);
    }
    if (url.pathname === '/rest/v1/purchases') return json([]);
    if (url.pathname === '/rest/v1/booking_checkins') {
      if (req.method() === 'POST') {
        results.checkins.push(req.postDataJSON());
        return route.fulfill({ status: 201 });
      }
      const today = new Date().toISOString().slice(0, 10);
      return json(results.checkins.map((c) => ({ campaign: c.campaign, bookings: c.bookings, checkin_date: today })));
    }
    if (url.pathname === '/rest/v1/rpc/ensure_weekly_actions') return json(results.actions);
    if (url.pathname === '/rest/v1/weekly_actions' && req.method() === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '');
      Object.assign(results.actions.find((a) => a.id === id) ?? {}, req.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    // Events & Community.
    const one = (req.headers().accept ?? '').includes('vnd.pgrst.object');
    const idParam = (name) => url.searchParams.get(name)?.replace('eq.', '');
    if (url.pathname === '/rest/v1/events') {
      if (req.method() === 'POST') {
        const ev = { id: 'e1e1e1e1-0000-4000-8000-000000000001', business_id: 'b1', template_id: null, objective: '', start_time: '', location: '', capacity: null, budget: null, audience: '', services: [], offer: '', status: 'planned', ...req.postDataJSON() };
        results.events.push(ev);
        return json(one ? ev : [ev], 201);
      }
      if (req.method() === 'PATCH') {
        Object.assign(results.events.find((e) => e.id === idParam('id')) ?? {}, req.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      const rows = idParam('id') ? results.events.filter((e) => e.id === idParam('id')) : results.events;
      return json(one ? (rows[0] ?? null) : rows);
    }
    if (url.pathname === '/rest/v1/rpc/save_event_assets') {
      const { p_event_id, p_assets } = req.postDataJSON();
      const saved = p_assets.map((a) => {
        let row = results.assets.find((x) => x.event_id === p_event_id && x.kind === a.kind);
        if (!row) results.assets.push((row = { id: `as-${results.assets.length}`, event_id: p_event_id, kind: a.kind }));
        Object.assign(row, { content: a.content, status: a.needs_review ? 'needs_review' : 'draft', approved_at: null });
        return row;
      });
      return json(saved);
    }
    if (url.pathname === '/rest/v1/rpc/approve_event_asset') {
      const row = results.assets.find((x) => x.id === req.postDataJSON().p_asset_id);
      Object.assign(row, { status: 'approved', approved_at: new Date().toISOString() });
      return json(row);
    }
    if (url.pathname === '/rest/v1/event_assets') return json(results.assets.filter((a) => a.event_id === idParam('event_id')));
    if (url.pathname === '/rest/v1/tasks') {
      if (req.method() === 'POST') {
        const t = { id: `t${results.tasks.length}`, status: 'todo', ...req.postDataJSON() };
        results.tasks.push(t);
        return json(one ? t : [t], 201);
      }
      if (req.method() === 'PATCH') {
        Object.assign(results.tasks.find((t) => t.id === idParam('id')) ?? {}, req.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      return json(results.tasks.filter((t) => t.event_id === idParam('event_id')));
    }
    // Carousels and Instagram tools.
    if (url.pathname === '/rest/v1/carousels') {
      if (req.method() === 'POST') {
        results.carousel = { id: 'c1c1c1c1-0000-4000-8000-000000000001', business_id: 'b1', accent: '#650D28', event_id: null, status: 'draft', approved_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...req.postDataJSON() };
        return json(one ? { id: results.carousel.id } : [{ id: results.carousel.id }], 201);
      }
      const rows = results.carousel && (!idParam('id') || idParam('id') === results.carousel.id) ? [results.carousel] : [];
      return json(one ? (rows[0] ?? null) : rows);
    }
    if (url.pathname === '/rest/v1/carousel_slides') return json(results.slides.map((sl, i) => ({ position: i + 1, ...sl })));
    if (url.pathname === '/rest/v1/rpc/save_carousel') {
      const body = req.postDataJSON();
      results.slides = body.p_slides;
      Object.assign(results.carousel, { title: body.p_title, caption: body.p_caption, accent: body.p_accent, status: 'draft', approved_at: null, updated_at: new Date().toISOString() });
      results.saves = (results.saves ?? 0) + 1;
      return json(results.carousel);
    }
    if (url.pathname === '/rest/v1/rpc/approve_carousel') {
      Object.assign(results.carousel, { status: 'approved', approved_at: new Date().toISOString() });
      return json(results.carousel);
    }
    if (url.pathname === '/rest/v1/ig_drafts') {
      if (req.method() === 'POST') {
        const d = { id: `d${results.drafts.length}`, created_at: new Date().toISOString(), ...req.postDataJSON() };
        results.drafts.unshift(d);
        return json(one ? d : [d], 201);
      }
      return json(results.drafts);
    }
    if (url.pathname === '/rest/v1/rpc/save_instagram_profile') {
      results.voice = req.postDataJSON();
      return route.fulfill({ status: 204 });
    }
    return json({ message: `unmocked ${url.pathname}` }, 404);
  });

  const v = viewport.name;
  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  check(`${v}: signed-out visitors land on sign in`, page.url().endsWith('/sign-in'), page.url());
  check(`${v}: page title`, (await page.title()).startsWith('Welcome back'), await page.title());

  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).join(',');
  });
  check(`${v}: Libre Baskerville and Poppins load under the CSP`, font.includes('LibreBaskerville_700Bold') && font.includes('Poppins_400Regular'), font);
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(`${v}: no horizontal scroll`, scrollW);
  await axe(page, `${v} sign in`);

  // Validation, then a wrong password.
  await page.getByRole('button', { name: 'Sign in' }).click();
  check(`${v}: empty sign in shows field errors`, await page.getByText('Enter your email address.').isVisible());
  await field(page, 'Email').fill('edel@example.com');
  await field(page, 'Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByText(/do not match/).waitFor();
  check(`${v}: wrong password shows a plain-language error`, true);

  // Keyboard: Tab reaches the Show password control and it has a visible focus ring.
  await field(page, 'Password').focus();
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth);
  check(`${v}: focused control shows a 2px focus ring`, outline.includes('solid') && outline.includes('2px'), outline);

  // Sign up path.
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  check(`${v}: sign up shows the monthly price and the no-contract promise`, (await page.getByText('$59 a week, about $256 a month').isVisible()) && (await page.getByText('No contract').isVisible()));
  await field(page, 'Email').fill('new@example.com');
  await field(page, 'Password').fill('glowing1');
  await field(page, 'Confirm password').fill('glowing1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('heading', { name: 'Check your email' }).waitFor();
  check(`${v}: sign up asks for email confirmation`, true);
  await page.getByRole('link', { name: 'Back to sign in' }).click();

  // Sign in → onboarding.
  await field(page, 'Email').fill('edel@example.com');
  await field(page, 'Password').fill('glowing1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Your business' }).waitFor();
  check(`${v}: a new account goes to onboarding`, page.url().endsWith('/onboarding'), page.url());
  const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => !k.endsWith('-code-verifier')));
  check(`${v}: no session token in localStorage`, stored.length === 0, stored.join(','));
  await axe(page, `${v} onboarding`);

  await field(page, 'Business name').fill('Glow Studio');
  await field(page, 'Country').fill('new z');
  await page.getByRole('radio', { name: 'New Zealand' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('radio', { name: /^Solo therapist/ }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('radio', { name: /^I work alone/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await field(page, 'Service name').fill('Facial');
  await field(page, 'Price (NZD)').fill('120');
  await page.getByRole('button', { name: 'Continue' }).click();
  await field(page, 'Word 1').fill('warm');
  await field(page, 'Word 2').fill('calm');
  await field(page, 'Word 3').fill('expert');
  await axe(page, `${v} onboarding step 5`);
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).waitFor();
  check(`${v}: finishing onboarding opens Home`, page.url().endsWith('/home'), page.url());
  check(`${v}: onboarding payload`, results.payload?.p_country === 'NZ' && results.payload?.p_currency === 'NZD' && results.payload?.p_workspace_mode === 'solo', JSON.stringify(results.payload));
  await page.getByText(/Facial/).first().waitFor();
  check(`${v}: Home shows the saved profile`, await page.getByText('warm, calm, expert').isVisible());
  await axe(page, `${v} home`);
  if (v === 'phone') await page.screenshot({ path: 'e2e/screenshots/home-phone.png', fullPage: true });

  // Home headline: bookings from campaigns, this week's actions, trackable link.
  await page.getByRole('button', { name: 'Add 1 booking' }).click();
  await page.getByText(/Added 1 booking from/).waitFor();
  check(`${v}: one-tap booking check-in is saved`, results.checkins[0]?.bookings === 1 && /campaign$/.test(results.checkins[0]?.campaign ?? ''), JSON.stringify(results.checkins));
  check(`${v}: Home headline shows bookings from campaigns`, await page.getByLabel('1 bookings from campaigns this month').isVisible());
  await page.getByRole('checkbox', { name: 'Post this week’s campaign post' }).click();
  await page.waitForTimeout(300);
  check(`${v}: weekly action ticks off`, results.actions[0].done === true && Boolean(results.actions[0].done_at));
  check(`${v}: invoices sit under More on Home`, await page.getByRole('link', { name: 'Invoices and purchases' }).isVisible());
  await axe(page, `${v} home with bookings`);
  if (v === 'phone') await page.screenshot({ path: 'e2e/screenshots/home-bookings-phone.png', fullPage: true });

  // App shell from the prototype: burgundy sidebar on desktop, five bottom tabs on phones.
  const mainNav = page.getByRole('navigation', { name: 'Main' });
  const navLink = (name) => mainNav.getByRole('link', { name, exact: true });
  check(`${v}: main navigation is shown`, await mainNav.isVisible());
  if (v === 'desktop') {
    check(`desktop: sidebar is Deep Burgundy`, (await mainNav.evaluate((el) => getComputedStyle(el).backgroundColor)) === 'rgb(64, 9, 25)');
    check(`desktop: Overview is the current page`, (await navLink('Overview').getAttribute('aria-current')) === 'page');
    await navLink('Carousel Editor').click();
    await page.getByRole('heading', { name: 'Carousels', exact: true }).filter({ visible: true }).waitFor();
    check(`desktop: sidebar opens the Carousel Editor`, page.url().endsWith('/carousels'), page.url());
    check(`desktop: Carousel Editor is highlighted`, (await navLink('Carousel Editor').getAttribute('aria-current')) === 'page');
    await page.screenshot({ path: 'e2e/screenshots/shell-desktop.png' });
    await navLink('Overview').click();
  } else {
    check(`phone: five bottom tabs`, (await mainNav.getByRole('link').count()) === 5);
    check(`phone: Home tab is current`, (await navLink('Home').getAttribute('aria-current')) === 'page');
    await navLink('Create').click();
    await page.getByRole('heading', { name: 'Make something to post' }).filter({ visible: true }).waitFor();
    check(`phone: Create tab lists the content tools`, await page.getByRole('link', { name: /^Carousel Editor/ }).filter({ visible: true }).isVisible());
    await page.screenshot({ path: 'e2e/screenshots/create-phone.png' });
    await navLink('More').click();
    await page.getByRole('heading', { name: 'Everything else' }).filter({ visible: true }).waitFor();
    check(`phone: More tab is current`, (await navLink('More').getAttribute('aria-current')) === 'page');
    await axe(page, 'phone more');
    await page.screenshot({ path: 'e2e/screenshots/more-phone.png', fullPage: true });
    await navLink('Home').click();
  }
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).filter({ visible: true }).waitFor();

  // Branded designs.
  await page.getByRole('link', { name: 'Create branded designs' }).click();
  await page.getByRole('heading', { name: 'Branded post designs' }).waitFor();
  await field(page, 'Offer line (optional)').fill('Free LED add-on this December');
  check(`${v}: five branded designs render`, (await page.locator('svg text').filter({ hasText: 'FREE LED ADD-ON THIS DECEMBER' }).count()) === 5);
  check(`${v}: "why this is yours" names the service and voice`, await page.getByText(/your voice: warm, calm, expert/).isVisible());
  await axe(page, `${v} designs`);
  if (v === 'desktop') {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG: Offer post, burgundy' }).click()]);
    check(`${v}: PNG download`, download.suggestedFilename() === 'glow-studio-offer-dark.png', download.suggestedFilename());
    await page.screenshot({ path: 'e2e/screenshots/designs-desktop.png', fullPage: true });
  }
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Plan, pricing and help' }).filter({ visible: true }).click();
  await page.getByText('$59 a week, about $256 a month').filter({ visible: true }).waitFor();
  check(`${v}: plan page shows the simple pricing promise`, await page.getByText('Cancel any time, straight from Settings').filter({ visible: true }).isVisible());
  check(`${v}: plan page shows the setup fee and founders line`, await page.getByText('One-time setup: $149').filter({ visible: true }).isVisible() && await page.getByText(/Founding members keep their price and their bonuses/).filter({ visible: true }).first().isVisible());
  check(`${v}: plan page shows the support reply time`, await page.getByText(/We reply within 24 to 48 hours/).filter({ visible: true }).first().isVisible());
  await axe(page, `${v} plan`);
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).filter({ visible: true }).waitFor();

  // Invoices: create one from a service, check the tax line, record a payment.
  await page.getByRole('link', { name: 'Invoices and purchases' }).click();
  await page.getByRole('heading', { name: 'Invoices and purchases' }).waitFor();
  await page.getByText('No invoices yet').waitFor();
  await axe(page, `${v} invoices`);
  await page.getByRole('link', { name: 'New invoice' }).click();
  await page.getByRole('heading', { name: 'New invoice', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Save and mark as sent' }).click();
  check(`${v}: invoice form explains what is missing`, await page.getByText('Add who this invoice is for.').isVisible());
  await field(page, 'Customer name').fill('Mia');
  await page.getByRole('button', { name: /^Facial/ }).click();
  await axe(page, `${v} new invoice`);
  if (v === 'desktop') await page.screenshot({ path: 'e2e/screenshots/new-invoice-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Save and mark as sent' }).click();
  await page.getByRole('heading', { name: 'INV-0001' }).waitFor();
  check(`${v}: invoice saves with the service line`, results.invoice?.invoice_items?.[0]?.description === 'Facial' && results.invoice?.status === 'sent', JSON.stringify(results.invoice?.invoice_items));
  check(`${v}: invoice shows the GST included`, await page.getByText('GST included (15%)').filter({ visible: true }).isVisible());
  await axe(page, `${v} invoice`);
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('radio', { name: 'Cash' }).click();
  await page.getByRole('button', { name: 'Confirm paid by Cash' }).click();
  await page.getByText('INV-0001 is marked paid by Cash.').waitFor();
  check(`${v}: payment recorded with method`, results.invoice.status === 'paid' && results.invoice.payment_method === 'Cash');
  if (v === 'phone') await page.screenshot({ path: 'e2e/screenshots/invoice-phone.png', fullPage: true });

  // Brand settings: switch to the Modern font style. (A reload would sign out, since web sessions live in memory.)
  await page.getByRole('link', { name: 'Back to invoices' }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Brand settings: logo, fonts and tax' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Brand settings' }).waitFor();
  await axe(page, `${v} brand settings`);
  await page.getByRole('radio', { name: /^Modern/ }).click();
  await page.getByRole('button', { name: 'Save brand settings' }).click();
  await page.getByText('Your brand settings are saved.').waitFor();
  check(`${v}: brand settings save the font style and tax`, results.brand?.font_style === 'modern' && results.brand?.tax_rate === 15, JSON.stringify(results.brand));
  const headingFont = await page.getByRole('heading', { name: 'Brand settings' }).evaluate((el) => getComputedStyle(el).fontFamily);
  check(`${v}: headings switch to Poppins Bold`, headingFont.includes('Poppins_700Bold'), headingFont);
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).filter({ visible: true }).waitFor();

  // Events & Community: plan a quarter, get the kit, approve and assign a piece.
  await page.getByRole('link', { name: 'Plan your events' }).filter({ visible: true }).click();
  await page.getByText('Quarter 1, summer').filter({ visible: true }).waitFor();
  check(`${v}: planner suggests a southern-hemisphere solo event for Q1`, await page.getByText(/^Suggested: Local Business Collaboration/).filter({ visible: true }).first().isVisible());
  await axe(page, `${v} events planner`);
  await page.getByRole('button', { name: 'Plan quarter 1 event' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Create event and campaign' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Local Business Collaboration' }).filter({ visible: true }).waitFor();
  check(`${v}: creating an event writes all 19 kit pieces`, results.assets.length === 19, String(results.assets.length));
  check(`${v}: kit links are tracked`, results.assets.some((a) => /utm_campaign=/.test(a.content)) || results.assets.every((a) => !/https?:/.test(a.content)));
  check(`${v}: kit is grouped before, on and after the day`, await page.getByRole('heading', { name: 'On the day' }).filter({ visible: true }).isVisible());
  await page.getByRole('button', { name: 'Approve Event announcement' }).filter({ visible: true }).click();
  await page.getByText('Approved and ready to share.').filter({ visible: true }).waitFor();
  check(`${v}: owner approves a kit piece`, results.assets.find((a) => a.kind === 'announcement')?.status === 'approved');
  await page.getByRole('button', { name: 'Assign SMS invitation' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Add task' }).filter({ visible: true }).click();
  await page.getByRole('checkbox', { name: 'SMS invitation for Local Business Collaboration' }).filter({ visible: true }).waitFor();
  check(`${v}: assigning creates a team task with the copy`, results.tasks[0]?.assignee === 'front_of_house' && Boolean(results.tasks[0]?.copy_text), JSON.stringify(results.tasks[0]?.assignee));
  await page.getByRole('checkbox', { name: 'SMS invitation for Local Business Collaboration' }).filter({ visible: true }).click();
  await page.waitForTimeout(300);
  check(`${v}: a team task ticks off`, results.tasks[0]?.status === 'done');
  check(`${v}: AI rewrite is hidden when the AI writer is not set up`, (await page.getByRole('button', { name: /^Rewrite with AI/ }).count()) === 0);
  await axe(page, `${v} event campaign`);
  if (v === 'phone') await page.screenshot({ path: 'e2e/screenshots/event-campaign-phone.png', fullPage: true });
  await page.getByRole('link', { name: 'Back to events' }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).filter({ visible: true }).waitFor();

  // Carousel editor: start from the recipe, edit the hook, approval waits for real text, download.
  await page.getByRole('link', { name: 'Make a carousel' }).filter({ visible: true }).click();
  await page.getByText('No carousels yet.').filter({ visible: true }).waitFor();
  await axe(page, `${v} carousels`);
  await field(page, 'Topic').fill('4 steps to calmer winter skin');
  await page.getByRole('button', { name: 'Start from the 8-slide recipe' }).filter({ visible: true }).click();
  await page.getByText('8 slides · Draft').filter({ visible: true }).waitFor();
  check(`${v}: a new carousel saves the 8-slide recipe`, results.slides.length === 8 && results.slides[0].kind === 'cover' && results.slides[7].kind === 'cta', JSON.stringify(results.slides.map((x) => x.kind)));
  check(`${v}: example text blocks approval`, await page.getByRole('button', { name: 'Approve carousel' }).filter({ visible: true }).isDisabled());
  check(`${v}: AI carousel writing is hidden when it is not set up`, (await page.getByRole('button', { name: 'Write the caption with AI' }).count()) === 0);
  await field(page, 'Hook').fill('The 3 mistakes making your winter skin worse');
  await page.getByRole('tab', { name: 'Slide 3, Step' }).filter({ visible: true }).click();
  await page.getByText('Slide 3: Step').filter({ visible: true }).waitFor();
  await field(page, 'Headline').fill('Swap your foaming cleanser for a cream one');
  await page.getByRole('button', { name: 'Save carousel' }).filter({ visible: true }).click();
  await page.getByText('8 slides · Draft').filter({ visible: true }).waitFor();
  check(`${v}: saving sends every slide with the edits`, results.slides[0].headline === 'The 3 mistakes making your winter skin worse' && results.slides[2].headline === 'Swap your foaming cleanser for a cream one', JSON.stringify([results.slides[0].headline, results.slides[2].headline]));
  await axe(page, `${v} carousel editor`);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all slides (PNG)' }).filter({ visible: true }).click()]);
  check(`${v}: slides download as numbered PNGs`, /^4-steps-to-calmer-winter-skin-slide-01\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.getByText('Downloaded 8 slides.').filter({ visible: true }).waitFor();
  if (v === 'phone') await page.screenshot({ path: 'e2e/screenshots/carousel-editor-phone.png', fullPage: true });
  await page.getByRole('link', { name: 'Back to carousels' }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Open 4 steps to calmer winter skin' }).filter({ visible: true }).waitFor();
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();

  // Instagram tools: hook score, voice profile, saved hook.
  await page.getByRole('link', { name: 'Open Instagram tools' }).filter({ visible: true }).click();
  await page.getByText('Your voice profile').filter({ visible: true }).waitFor();
  await axe(page, `${v} Instagram tools`);
  await field(page, 'Hook').fill('The 3 mistakes making your winter skin worse');
  await page.getByText('Hook score: 100 out of 100').filter({ visible: true }).waitFor();
  check(`${v}: hook scorer scores a strong hook`, true);
  await page.getByRole('button', { name: 'Save hook' }).filter({ visible: true }).click();
  await page.getByText('Saved to your drafts.').filter({ visible: true }).waitFor();
  check(`${v}: saving a hook keeps it in drafts`, results.drafts[0]?.kind === 'hook' && results.drafts[0]?.meta?.score === 100, JSON.stringify(results.drafts[0]));
  await field(page, 'Instagram handle').fill('@glow.studio');
  await field(page, 'Sample 1').fill('Calm skin starts with a calm routine. Book your skin check through the link in our bio.');
  await page.getByRole('button', { name: 'Draft from my samples' }).filter({ visible: true }).click();
  check(`${v}: voice profile drafts from the samples`, (await field(page, 'Voice profile').inputValue()).startsWith('How Glow Studio sounds: warm, calm, expert.'));
  await page.getByRole('button', { name: 'Save voice profile' }).filter({ visible: true }).click();
  await page.getByText('Voice profile saved. Every writing tool now uses it.').filter({ visible: true }).waitFor();
  check(`${v}: voice profile saves through the RPC`, results.voice?.p_handle === 'glow.studio' && results.voice?.p_voice_samples?.length === 3, JSON.stringify(results.voice?.p_handle));
  check(`${v}: AI Instagram tools are hidden when the AI writer is not set up`, (await page.getByText('Write with AI').count()) === 0);
  await page.getByRole('link', { name: 'Back to home' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Welcome, Glow Studio' }).filter({ visible: true }).waitFor();

  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  check(`${v}: sign out returns to sign in`, true);

  await page.goto(`${BASE}/design-system`);
  await page.getByRole('heading', { name: 'Colour' }).waitFor();
  await axe(page, `${v} design system`);
  if (v === 'desktop') await page.screenshot({ path: 'e2e/screenshots/design-system-desktop.png', fullPage: true });

  const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  check(`${v}: installable app manifest`, manifest.short_name === 'Beauty Hub' && manifest.display === 'standalone' && manifest.icons.some((i) => i.sizes === '512x512'));
  check(`${v}: iPhone home screen icon is linked`, (await page.locator('link[rel="apple-touch-icon"]').count()) === 1);

  const cspErrors = consoleErrors.filter((e) => /Content Security Policy|Refused to/i.test(e));
  check(`${v}: no CSP violations`, cspErrors.length === 0, cspErrors.join(' | '));
  const otherErrors = consoleErrors.filter((e) => !/Failed to load resource: the server responded with a status of 400/.test(e) && !cspErrors.includes(e));
  check(`${v}: no console errors`, otherErrors.length === 0, otherErrors.slice(0, 3).join(' | '));
  await context.close();
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);

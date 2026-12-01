// Row Level Security tests for the onboarding schema.
// Run with: npm run test:db  (uses PGlite, an in-process Postgres, so no Docker is needed.)
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, '..', 'migrations');

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

const validArgs = {
  name: 'Glow Studio',
  country: 'AU',
  currency: 'AUD',
  type: 'clinic',
  mode: 'solo',
  services: JSON.stringify([{ name: 'Hydrafacial', price: 189 }]),
  link: 'https://book.example.com/glow',
  voice: ['warm', 'expert', 'calm'],
  sample: 'Your skin, but glowing.',
};

let db;

/** Runs fn inside a transaction as the given user (or anon), then rolls back unless keep. */
async function as(user, fn, { keep = false } = {}) {
  await db.exec('begin');
  try {
    if (user) {
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
      await db.exec('set local role authenticated');
    } else {
      await db.exec('set local role anon');
    }
    const result = await fn();
    await db.exec(keep ? 'commit' : 'rollback');
    return result;
  } catch (err) {
    await db.exec('rollback');
    throw err;
  }
}

function onboard(overrides = {}) {
  const a = { ...validArgs, ...overrides };
  return db.query(
    `select public.complete_onboarding($1, $2, $3, $4::public.business_type, $5::public.workspace_mode, $6::jsonb, $7, $8::text[], $9) as id`,
    [a.name, a.country, a.currency, a.type, a.mode, a.services, a.link, a.voice, a.sample],
  );
}

before(async () => {
  db = new PGlite();
  await db.exec(readFileSync(join(here, 'auth-shim.sql'), 'utf8'));
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
  }
  await db.query(`insert into auth.users (id, email) values ($1, 'alice@example.com'), ($2, 'bob@example.com')`, [ALICE, BOB]);
});

after(async () => {
  await db?.close();
});

describe('complete_onboarding', () => {
  test('creates the business, owner membership and profile together', async () => {
    const { rows } = await as(ALICE, () => onboard(), { keep: true });
    assert.ok(rows[0].id);
    const check = await db.query(
      `select b.name, b.country, m.role, p.currency, p.brand_voice, p.services
         from public.businesses b
         join public.members m on m.business_id = b.id
         join public.business_profile p on p.business_id = b.id
        where b.id = $1`,
      [rows[0].id],
    );
    assert.equal(check.rows.length, 1);
    assert.equal(check.rows[0].role, 'owner');
    assert.equal(check.rows[0].country, 'AU');
    assert.equal(check.rows[0].currency, 'AUD');
    assert.deepEqual(check.rows[0].brand_voice, ['warm', 'expert', 'calm']);
  });

  test('refuses a second business for the same owner', async () => {
    await assert.rejects(as(ALICE, () => onboard({ name: 'Second' })), /already has a business/);
  });

  test('refuses anonymous callers', async () => {
    await assert.rejects(as(null, () => onboard()), /permission denied/);
  });

  test('validates services and brand voice', async () => {
    await assert.rejects(as(BOB, () => onboard({ services: '[]' })), /at least one service/);
    await assert.rejects(as(BOB, () => onboard({ services: JSON.stringify([{ name: 'Facial', price: -5 }]) })), /name and a price/);
    await assert.rejects(as(BOB, () => onboard({ services: JSON.stringify([{ name: '', price: 5 }]) })), /name and a price/);
    await assert.rejects(as(BOB, () => onboard({ voice: ['warm', 'calm'] })), /three words/);
    await assert.rejects(as(BOB, () => onboard({ country: 'Australia' })), /two-letter ISO code/);
    await assert.rejects(as(BOB, () => onboard({ currency: 'dollars' })), /three-letter ISO code/);
    await assert.rejects(as(BOB, () => onboard({ name: '   ' })), /name is required/);
    await assert.rejects(as(BOB, () => onboard({ link: 'javascript:alert(1)' })), /violates check constraint/);
  });
});

describe('row level security', () => {
  test('an owner sees only their own business', async () => {
    await as(BOB, () => onboard({ name: 'Bob Beauty', country: 'GB', currency: 'GBP' }), { keep: true });
    const alice = await as(ALICE, () => db.query('select name from public.businesses'));
    assert.deepEqual(alice.rows.map((r) => r.name), ['Glow Studio']);
    const bob = await as(BOB, () => db.query('select name from public.businesses'));
    assert.deepEqual(bob.rows.map((r) => r.name), ['Bob Beauty']);
  });

  test('members and profiles of other businesses are invisible', async () => {
    const members = await as(ALICE, () => db.query('select user_id from public.members'));
    assert.deepEqual(members.rows.map((r) => r.user_id), [ALICE]);
    const profiles = await as(ALICE, () => db.query('select currency from public.business_profile'));
    assert.deepEqual(profiles.rows.map((r) => r.currency), ['AUD']);
  });

  test('anonymous users can read nothing', async () => {
    await assert.rejects(as(null, () => db.query('select * from public.businesses')), /permission denied/);
    await assert.rejects(as(null, () => db.query('select * from public.members')), /permission denied/);
    await assert.rejects(as(null, () => db.query('select * from public.business_profile')), /permission denied/);
  });

  test("an owner can update their own profile but not someone else's", async () => {
    const own = await as(ALICE, () =>
      db.query(`update public.business_profile set booking_link = 'https://new.example.com' returning business_id`),
    );
    assert.equal(own.rows.length, 1);
    const bobBiz = (await db.query(`select id from public.businesses where name = 'Bob Beauty'`)).rows[0].id;
    const other = await as(ALICE, () =>
      db.query(`update public.business_profile set booking_link = 'https://evil.example.com' where business_id = $1 returning 1`, [bobBiz]),
    );
    assert.equal(other.rows.length, 0);
    const bizOther = await as(ALICE, () =>
      db.query(`update public.businesses set name = 'Hacked' where id = $1 returning 1`, [bobBiz]),
    );
    assert.equal(bizOther.rows.length, 0);
  });

  test('clients cannot insert businesses or memberships directly', async () => {
    await assert.rejects(
      as(BOB, () =>
        db.query(
          `insert into public.businesses (name, country, business_type, created_by) values ('X', 'US', 'salon', $1)`,
          [BOB],
        ),
      ),
      /permission denied/,
    );
    const aliceBiz = (await db.query(`select id from public.businesses where name = 'Glow Studio'`)).rows[0].id;
    await assert.rejects(
      as(BOB, () =>
        db.query(`insert into public.members (business_id, user_id, role) values ($1, $2, 'owner')`, [aliceBiz, BOB]),
      ),
      /permission denied/,
    );
  });

  test('clients cannot change ownership columns or delete', async () => {
    await assert.rejects(
      as(ALICE, () => db.query(`update public.businesses set created_by = $1`, [BOB])),
      /permission denied/,
    );
    await assert.rejects(as(ALICE, () => db.query(`delete from public.businesses`)), /permission denied/);
    await assert.rejects(as(ALICE, () => db.query(`update public.members set role = 'va'`)), /permission denied/);
  });

  test('a non-owner member can read but not edit', async () => {
    const CARA = '33333333-3333-4333-8333-333333333333';
    await db.query(`insert into auth.users (id, email) values ($1, 'cara@example.com')`, [CARA]);
    const aliceBiz = (await db.query(`select id from public.businesses where name = 'Glow Studio'`)).rows[0].id;
    // Simulates a future invite (inserted by the service role, which bypasses RLS).
    await db.query(`insert into public.members (business_id, user_id, role) values ($1, $2, 'front_of_house')`, [aliceBiz, CARA]);
    const read = await as(CARA, () => db.query('select name from public.businesses'));
    assert.deepEqual(read.rows.map((r) => r.name), ['Glow Studio']);
    const edit = await as(CARA, () => db.query(`update public.businesses set name = 'Mine now' returning 1`));
    assert.equal(edit.rows.length, 0);
  });
});

describe('brand settings, invoices and purchases', () => {
  const bizOf = async (name) => (await db.query('select id from public.businesses where name = $1', [name])).rows[0].id;
  const save = (biz, id, inv, items) =>
    db.query('select public.save_invoice($1, $2, $3::jsonb, $4::jsonb) as id', [biz, id, JSON.stringify(inv), JSON.stringify(items)]);
  const sample = { customer_name: 'Amelia Hart', customer_email: 'amelia@example.com', issue_date: '2026-11-20', due_date: '2026-12-04', status: 'sent', discount: 0 };
  const lines = [{ description: 'Hydrating facial', quantity: 1, unit_price: 149 }, { description: 'Serum', quantity: 2, unit_price: 68, kind: 'product' }];

  test('owners can set font style, tax and logo path; bad values are refused', async () => {
    const ok = await as(ALICE, () =>
      db.query(`update public.business_profile set font_style = 'modern', tax_name = 'GST', tax_rate = 10, logo_path = 'x/logo.png' returning font_style`),
    { keep: true });
    assert.equal(ok.rows[0].font_style, 'modern');
    await assert.rejects(as(ALICE, () => db.query(`update public.business_profile set font_style = 'comic'`)), /check constraint/);
    await assert.rejects(as(ALICE, () => db.query(`update public.business_profile set tax_rate = 150`)), /check constraint/);
  });

  test('save_invoice numbers invoices per business and snapshots tax and currency', async () => {
    const alice = await bizOf('Glow Studio');
    const bob = await bizOf('Bob Beauty');
    const a1 = (await as(ALICE, () => save(alice, null, sample, lines), { keep: true })).rows[0].id;
    const a2 = (await as(ALICE, () => save(alice, null, { ...sample, customer_name: 'Rosewood' }, lines.slice(0, 1)), { keep: true })).rows[0].id;
    const b1 = (await as(BOB, () => save(bob, null, sample, lines), { keep: true })).rows[0].id;
    const rows = (await db.query('select id, number, currency, tax_name, tax_rate from public.invoices where id = any($1) order by number', [[a1, a2, b1]])).rows;
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId[a1].number, 'INV-0001');
    assert.equal(byId[a2].number, 'INV-0002');
    assert.equal(byId[b1].number, 'INV-0001');
    assert.equal(byId[a1].currency, 'AUD');
    assert.equal(byId[a1].tax_name, 'GST');
    assert.equal(Number(byId[a1].tax_rate), 10);
    const items = await db.query('select description, position from public.invoice_items where invoice_id = $1 order by position', [a1]);
    assert.deepEqual(items.rows.map((r) => r.description), ['Hydrating facial', 'Serum']);
  });

  test('editing an invoice replaces its lines', async () => {
    const alice = await bizOf('Glow Studio');
    const id = (await db.query(`select id from public.invoices where business_id = $1 and number = 'INV-0001'`, [alice])).rows[0].id;
    await as(ALICE, () => save(alice, id, { ...sample, discount: 10 }, [{ description: 'Peel', quantity: 1, unit_price: 120 }]), { keep: true });
    const items = await db.query('select description from public.invoice_items where invoice_id = $1', [id]);
    assert.deepEqual(items.rows.map((r) => r.description), ['Peel']);
  });

  test('other businesses cannot see or save invoices', async () => {
    const alice = await bizOf('Glow Studio');
    const seen = await as(BOB, () => db.query('select business_id from public.invoices'));
    assert.ok(seen.rows.every((r) => r.business_id !== alice));
    const items = await as(BOB, () => db.query('select business_id from public.invoice_items'));
    assert.ok(items.rows.every((r) => r.business_id !== alice));
    await assert.rejects(as(BOB, () => save(alice, null, sample, lines)), /Only owners and front of house/);
    await assert.rejects(as(null, () => save(alice, null, sample, lines)), /permission denied/);
  });

  test('front of house can invoice; marking paid needs a paid date', async () => {
    const alice = await bizOf('Glow Studio');
    const CARA = '33333333-3333-4333-8333-333333333333';
    const id = (await as(CARA, () => save(alice, null, sample, lines), { keep: true })).rows[0].id;
    await assert.rejects(as(CARA, () => db.query(`update public.invoices set status = 'paid' where id = $1`, [id])), /check constraint/);
    const paid = await as(CARA, () =>
      db.query(`update public.invoices set status = 'paid', paid_on = '2026-11-29', payment_method = 'Card' where id = $1 returning status`, [id]),
    );
    assert.equal(paid.rows[0].status, 'paid');
    await assert.rejects(as(CARA, () => db.query(`update public.invoices set customer_name = 'x' where id = $1`, [id])), /permission denied/);
    const del = await as(CARA, () => db.query('delete from public.invoices where id = $1 returning 1', [id]));
    assert.equal(del.rows.length, 0);
  });

  test('purchases are owner-only', async () => {
    const alice = await bizOf('Glow Studio');
    const CARA = '33333333-3333-4333-8333-333333333333';
    await as(ALICE, () => db.query(`insert into public.purchases (business_id, supplier, amount, category) values ($1, 'Dermal Supply', 816, 'Stock')`, [alice]), { keep: true });
    const own = await as(ALICE, () => db.query('select supplier from public.purchases'));
    assert.deepEqual(own.rows.map((r) => r.supplier), ['Dermal Supply']);
    const staff = await as(CARA, () => db.query('select supplier from public.purchases'));
    assert.equal(staff.rows.length, 0);
    await assert.rejects(
      as(CARA, () => db.query(`insert into public.purchases (business_id, supplier, amount) values ($1, 'X', 5)`, [alice])),
      /row-level security/,
    );
    await assert.rejects(as(ALICE, () => db.query(`insert into public.purchases (business_id, supplier, amount) values ($1, 'X', 0)`, [alice])), /check constraint/);
  });

  test('logo files are limited to owners of that business folder', async () => {
    const alice = await bizOf('Glow Studio');
    const bob = await bizOf('Bob Beauty');
    const CARA = '33333333-3333-4333-8333-333333333333';
    await as(ALICE, () => db.query(`insert into storage.objects (bucket_id, name) values ('business-logos', $1)`, [`${alice}/logo.png`]), { keep: true });
    await assert.rejects(
      as(BOB, () => db.query(`insert into storage.objects (bucket_id, name) values ('business-logos', $1)`, [`${alice}/logo.png`])),
      /row-level security/,
    );
    await assert.rejects(
      as(CARA, () => db.query(`insert into storage.objects (bucket_id, name) values ('business-logos', $1)`, [`${alice}/x.png`])),
      /row-level security/,
    );
    await assert.rejects(
      as(ALICE, () => db.query(`insert into storage.objects (bucket_id, name) values ('business-logos', 'not-a-uuid/logo.png')`)),
      /row-level security/,
    );
    const staffView = await as(CARA, () => db.query(`select name from storage.objects where bucket_id = 'business-logos'`));
    assert.deepEqual(staffView.rows.map((r) => r.name), [`${alice}/logo.png`]);
    const bobView = await as(BOB, () => db.query(`select name from storage.objects where bucket_id = 'business-logos'`));
    assert.equal(bobView.rows.length, 0);
    void bob;
  });
});

describe('bookings from campaigns and weekly actions', () => {
  const bizOf = async (name) => (await db.query('select id from public.businesses where name = $1', [name])).rows[0].id;
  const CARA = '33333333-3333-4333-8333-333333333333';
  const MONDAY = '2026-11-30';

  test('owners and front of house record bookings; other businesses cannot see them', async () => {
    const alice = await bizOf('Glow Studio');
    await as(ALICE, () => db.query(`insert into public.booking_checkins (business_id, campaign, bookings) values ($1, 'December glow', 3)`, [alice]), { keep: true });
    await as(CARA, () => db.query(`insert into public.booking_checkins (business_id, campaign, bookings) values ($1, 'December glow', 1)`, [alice]), { keep: true });
    const total = await as(ALICE, () => db.query('select sum(bookings)::int as n from public.booking_checkins where business_id = $1', [alice]));
    assert.equal(total.rows[0].n, 4);
    const bob = await as(BOB, () => db.query('select 1 from public.booking_checkins where business_id = $1', [alice]));
    assert.equal(bob.rows.length, 0);
    await assert.rejects(
      as(BOB, () => db.query(`insert into public.booking_checkins (business_id, campaign, bookings) values ($1, 'x', 1)`, [alice])),
      /row-level security/,
    );
    await assert.rejects(
      as(ALICE, () => db.query(`insert into public.booking_checkins (business_id, campaign, bookings) values ($1, 'x', 0)`, [alice])),
      /check constraint/,
    );
  });

  test('weekly actions are created once per week and members can tick them off', async () => {
    const alice = await bizOf('Glow Studio');
    const first = await as(ALICE, () => db.query('select * from public.ensure_weekly_actions($1, $2)', [alice, MONDAY]), { keep: true });
    assert.equal(first.rows.length, 3);
    const again = await as(CARA, () => db.query('select * from public.ensure_weekly_actions($1, $2)', [alice, MONDAY]), { keep: true });
    assert.deepEqual(again.rows.map((r) => r.id), first.rows.map((r) => r.id));
    const id = first.rows[0].id;
    const ticked = await as(CARA, () => db.query('update public.weekly_actions set done = true, done_at = now() where id = $1 returning done', [id]), { keep: true });
    assert.equal(ticked.rows[0].done, true);
    await assert.rejects(as(CARA, () => db.query(`update public.weekly_actions set title = 'x' where id = $1`, [id])), /permission denied/);
    await assert.rejects(as(ALICE, () => db.query('select * from public.ensure_weekly_actions($1, $2)', [alice, '2026-12-01'])), /Monday/);
    await assert.rejects(as(BOB, () => db.query('select * from public.ensure_weekly_actions($1, $2)', [alice, MONDAY])), /Not a member/);
  });

  test('only the owner assigns actions', async () => {
    const alice = await bizOf('Glow Studio');
    const id = (await db.query('select id from public.weekly_actions where business_id = $1 and position = 1', [alice])).rows[0].id;
    await as(ALICE, () => db.query(`select public.assign_weekly_action($1, 'front_of_house')`, [id]), { keep: true });
    const row = await db.query('select assignee from public.weekly_actions where id = $1', [id]);
    assert.equal(row.rows[0].assignee, 'front_of_house');
    await assert.rejects(as(CARA, () => db.query(`select public.assign_weekly_action($1, 'va')`, [id])), /Only the owner/);
  });
});

describe('weekly email', () => {
  // Far enough ahead that check-ins dated today never fall in the week before it.
  const NEXT_MONDAY = '2027-03-01';
  const asService = async (fn) => {
    await db.exec('begin');
    try {
      await db.exec('set local role service_role');
      const r = await fn();
      await db.exec('commit');
      return r;
    } catch (err) {
      await db.exec('rollback');
      throw err;
    }
  };

  test('members cannot read the recipient list or the send log', async () => {
    await assert.rejects(as(ALICE, () => db.query('select * from public.weekly_nudge_recipients($1)', [NEXT_MONDAY])), /permission denied/);
    await assert.rejects(as(ALICE, () => db.query('select * from public.nudge_sends')), /permission denied/);
  });

  test('the service role gets each owner once, with last week’s bookings and this week’s actions', async () => {
    const alice = (await db.query(`select id from public.businesses where name = 'Glow Studio'`)).rows[0].id;
    await db.query(`insert into public.booking_checkins (business_id, campaign, checkin_date, bookings) values ($1, 'December glow', '2027-02-25', 2)`, [alice]);
    const { rows } = await asService(() => db.query('select * from public.weekly_nudge_recipients($1)', [NEXT_MONDAY]));
    const mine = rows.find((r) => r.business_id === alice);
    assert.equal(mine.owner_email, 'alice@example.com');
    assert.equal(mine.bookings_last_week, 2);
    assert.equal(mine.actions.length, 3);
    assert.equal(mine.actions[0], 'Post this week’s campaign post');
    await asService(() => db.query('insert into public.nudge_sends (business_id, week_start) values ($1, $2)', [alice, NEXT_MONDAY]));
    const again = await asService(() => db.query('select business_id from public.weekly_nudge_recipients($1)', [NEXT_MONDAY]));
    assert.ok(!again.rows.some((r) => r.business_id === alice));
  });

  test('owners can switch the email off', async () => {
    const bob = (await db.query(`select id from public.businesses where name = 'Bob Beauty'`)).rows[0].id;
    await as(BOB, () => db.query('update public.business_profile set weekly_email = false where business_id = $1', [bob]), { keep: true });
    const { rows } = await asService(() => db.query('select business_id from public.weekly_nudge_recipients($1)', ['2026-12-14']));
    assert.ok(!rows.some((r) => r.business_id === bob));
  });
});

describe('events and campaign kits', () => {
  const CARA = '33333333-3333-4333-8333-333333333333'; // front of house at Glow Studio
  const bizOf = async (name) => (await db.query('select id from public.businesses where name = $1', [name])).rows[0].id;
  const newEvent = (biz, name = 'Summer skin evening') =>
    db.query(
      `insert into public.events (business_id, category, name, event_date) values ($1, 'seasonal', $2, '2027-01-20') returning id`,
      [biz, name],
    );

  test('everyone signed in reads the 12 shared templates; anon cannot', async () => {
    const { rows } = await as(BOB, () => db.query('select category from public.event_templates where business_id is null'));
    assert.equal(rows.length, 12);
    await assert.rejects(as(null, () => db.query('select 1 from public.event_templates')), /permission denied/);
  });

  test('owners plan events; front of house can read but not plan; other businesses see nothing', async () => {
    const alice = await bizOf('Glow Studio');
    const { rows } = await as(ALICE, () => newEvent(alice), { keep: true });
    assert.ok(rows[0].id);
    const seen = await as(CARA, () => db.query('select name from public.events where business_id = $1', [alice]));
    assert.deepEqual(seen.rows.map((r) => r.name), ['Summer skin evening']);
    await assert.rejects(as(CARA, () => newEvent(alice, 'Mine')), /row-level security/);
    const bob = await as(BOB, () => db.query('select 1 from public.events where business_id = $1', [alice]));
    assert.equal(bob.rows.length, 0);
    await assert.rejects(as(BOB, () => newEvent(alice, 'Sneaky')), /row-level security/);
    await assert.rejects(as(ALICE, () => db.query(`update public.events set business_id = gen_random_uuid() where id = $1`, [rows[0].id])), /permission denied/);
  });

  test('kit assets save through the function, edits clear approval, and only owners approve', async () => {
    const alice = await bizOf('Glow Studio');
    const event = (await db.query(`select id from public.events where name = 'Summer skin evening'`)).rows[0].id;
    const saved = await as(
      ALICE,
      () => db.query(`select * from public.save_event_assets($1, $2::jsonb)`, [
        event,
        JSON.stringify([{ kind: 'announcement', content: 'Join us', needs_review: true }, { kind: 'run_sheet', content: '6pm doors' }]),
      ]),
      { keep: true },
    );
    assert.deepEqual(saved.rows.map((r) => r.status).sort(), ['draft', 'needs_review']);
    const ann = saved.rows.find((r) => r.kind === 'announcement').id;
    await assert.rejects(as(CARA, () => db.query('select public.approve_event_asset($1)', [ann])), /Only the owner/);
    await assert.rejects(
      as(CARA, () => db.query(`select * from public.save_event_assets($1, '[{"kind":"announcement","content":"x"}]'::jsonb)`, [event])),
      /Only the owner or a marketing integrator/,
    );
    await as(ALICE, () => db.query('select public.approve_event_asset($1)', [ann]), { keep: true });
    // Saving the same words keeps the approval; new words clear it.
    const same = await as(ALICE, () => db.query(`select status from public.save_event_assets($1, '[{"kind":"announcement","content":"Join us"}]'::jsonb)`, [event]), { keep: true });
    assert.equal(same.rows[0].status, 'approved');
    const changed = await as(ALICE, () => db.query(`select status, approved_at from public.save_event_assets($1, '[{"kind":"announcement","content":"Join us tonight"}]'::jsonb)`, [event]), { keep: true });
    assert.equal(changed.rows[0].status, 'draft');
    assert.equal(changed.rows[0].approved_at, null);
    await assert.rejects(
      as(ALICE, () => db.query(`select * from public.save_event_assets($1, '[{"kind":"made_up","content":"x"}]'::jsonb)`, [event])),
      /check constraint/,
    );
    await assert.rejects(as(ALICE, () => db.query(`insert into public.event_assets (event_id, business_id, kind, content) values ($1, $2, 'thank_you', 'x')`, [event, alice])), /permission denied/);
    const bobSees = await as(BOB, () => db.query('select 1 from public.event_assets where event_id = $1', [event]));
    assert.equal(bobSees.rows.length, 0);
  });

  test('duplicating copies the kit without approvals', async () => {
    const event = (await db.query(`select id from public.events where name = 'Summer skin evening'`)).rows[0].id;
    await as(ALICE, () => db.query(`select public.approve_event_asset(id) from public.event_assets where event_id = $1 and kind = 'announcement'`, [event]), { keep: true });
    const copy = await as(ALICE, () => db.query(`select id, name, event_date from public.duplicate_event($1, '2027-04-15')`, [event]), { keep: true });
    assert.equal(copy.rows[0].name, 'Summer skin evening (copy)');
    const assets = await db.query('select status from public.event_assets where event_id = $1', [copy.rows[0].id]);
    assert.equal(assets.rows.length, 2);
    assert.ok(assets.rows.every((r) => r.status !== 'approved'));
    await assert.rejects(as(BOB, () => db.query(`select public.duplicate_event($1, '2027-04-15')`, [event])), /Only the owner/);
  });

  test('owners assign tasks, any member ticks them off, other businesses cannot see them', async () => {
    const alice = await bizOf('Glow Studio');
    const event = (await db.query(`select id from public.events where name = 'Summer skin evening'`)).rows[0].id;
    const t = await as(
      ALICE,
      () => db.query(
        `insert into public.tasks (business_id, event_id, title, copy_text, assignee, due_date) values ($1, $2, 'Post the announcement', 'Join us', 'front_of_house', '2027-01-10') returning id`,
        [alice, event],
      ),
      { keep: true },
    );
    const done = await as(CARA, () => db.query(`update public.tasks set status = 'done', done_at = now() where id = $1 returning status`, [t.rows[0].id]), { keep: true });
    assert.equal(done.rows[0].status, 'done');
    await assert.rejects(as(CARA, () => db.query(`update public.tasks set title = 'x' where id = $1`, [t.rows[0].id])), /permission denied/);
    await assert.rejects(as(CARA, () => db.query(`insert into public.tasks (business_id, title) values ($1, 'x')`, [alice])), /row-level security/);
    const bob = await as(BOB, () => db.query('select 1 from public.tasks where business_id = $1', [alice]));
    assert.equal(bob.rows.length, 0);
  });

  test('AI writing is capped at 40 a day per business and closed to other roles', async () => {
    const alice = await bizOf('Glow Studio');
    const first = await as(ALICE, () => db.query('select public.claim_ai_generation($1) as left', [alice]), { keep: true });
    assert.equal(first.rows[0].left, 39);
    await db.query(`insert into public.ai_generations (business_id, user_id) select $1, $2 from generate_series(1, 39)`, [alice, ALICE]);
    const capped = await as(ALICE, () => db.query('select public.claim_ai_generation($1) as left', [alice]), { keep: true });
    assert.equal(capped.rows[0].left, -1);
    await assert.rejects(as(CARA, () => db.query('select public.claim_ai_generation($1)', [alice])), /Only the owner or a marketing integrator/);
    await assert.rejects(as(BOB, () => db.query('select public.claim_ai_generation($1)', [alice])), /Only the owner or a marketing integrator/);
    await assert.rejects(as(ALICE, () => db.query('select * from public.ai_generations')), /permission denied/);
  });

  test('owners can turn on the injectables safeguard flag', async () => {
    const alice = await bizOf('Glow Studio');
    const r = await as(ALICE, () => db.query('update public.business_profile set offers_injectables = true where business_id = $1 returning offers_injectables', [alice]));
    assert.equal(r.rows[0].offers_injectables, true);
  });
});

describe('carousels and Instagram tools', () => {
  const CARA = '33333333-3333-4333-8333-333333333333'; // front of house at Glow Studio
  const DEV = '44444444-4444-4444-8444-444444444444'; // marketing integrator at Glow Studio
  const bizOf = async (name) => (await db.query('select id from public.businesses where name = $1', [name])).rows[0].id;
  const slides = (n = 3, extra = {}) =>
    JSON.stringify(
      Array.from({ length: n }, (_, i) => ({ kind: i === 0 ? 'cover' : 'step', background: i === 0 ? 'brand' : 'blush', headline: `Slide ${i + 1}`, body: 'Body', ...extra })),
    );
  const newCarousel = (biz, title = 'Winter skin') =>
    db.query(`insert into public.carousels (business_id, title) values ($1, $2) returning id, status`, [biz, title]);

  test('setup: an integrator joins Glow Studio', async () => {
    const alice = await bizOf('Glow Studio');
    await db.query(`insert into auth.users (id, email) values ($1, 'dev@example.com')`, [DEV]);
    await db.query(`insert into public.members (business_id, user_id, role) values ($1, $2, 'integrator')`, [alice, DEV]);
  });

  test('owners and integrators make carousels; front of house reads; other businesses see nothing', async () => {
    const alice = await bizOf('Glow Studio');
    const { rows } = await as(DEV, () => newCarousel(alice), { keep: true });
    assert.equal(rows[0].status, 'draft');
    await as(DEV, () => db.query('select public.save_carousel($1, $2, $3, $4, $5::jsonb)', [rows[0].id, 'Winter skin', 'Caption', '#650D28', slides()]), { keep: true });
    const seen = await as(CARA, () => db.query('select count(*)::int as n from public.carousel_slides where carousel_id = $1', [rows[0].id]));
    assert.equal(seen.rows[0].n, 3);
    await assert.rejects(as(CARA, () => newCarousel(alice, 'Mine')), /row-level security/);
    await assert.rejects(as(CARA, () => db.query('select public.save_carousel($1, $2, $3, $4, $5::jsonb)', [rows[0].id, 'x', '', null, slides()])), /Only the owner or a marketing integrator/);
    const bob = await as(BOB, () => db.query('select 1 from public.carousels where business_id = $1', [alice]));
    assert.equal(bob.rows.length, 0);
    await assert.rejects(as(BOB, () => newCarousel(alice, 'Sneaky')), /row-level security/);
    await assert.rejects(as(ALICE, () => db.query(`update public.carousels set status = 'approved'`)), /permission denied/);
    await assert.rejects(as(ALICE, () => db.query(`insert into public.carousels (business_id, title, status) values ($1, 'x', 'approved')`, [alice])), /permission denied/);
    await assert.rejects(as(ALICE, () => db.query(`insert into public.carousel_slides (carousel_id, business_id, position, kind, background) values ($1, $2, 9, 'cta', 'brand')`, [rows[0].id, alice])), /permission denied/);
  });

  test('2 to 10 slides, photos only from the same business, and edits clear the owner approval', async () => {
    const alice = await bizOf('Glow Studio');
    const bob = await bizOf('Bob Beauty');
    const id = (await db.query(`select id from public.carousels where title = 'Winter skin'`)).rows[0].id;
    const save = (who, s, caption = 'Caption') => as(who, () => db.query('select status from public.save_carousel($1, $2, $3, $4, $5::jsonb)', [id, 'Winter skin', caption, '#650D28', s]), { keep: true });
    await assert.rejects(save(ALICE, slides(1)), /2 to 10 slides/);
    await assert.rejects(save(ALICE, slides(11)), /2 to 10 slides/);
    await assert.rejects(save(ALICE, slides(3, { kind: 'poster' })), /check constraint/);
    await assert.rejects(save(ALICE, slides(3, { image_path: `${bob}/x.jpg` })), /Photos must come from this business/);
    await save(ALICE, slides(3, { image_path: `${alice}/glow.jpg` }));
    await assert.rejects(as(DEV, () => db.query('select public.approve_carousel($1)', [id])), /Only the owner/);
    await as(ALICE, () => db.query('select public.approve_carousel($1)', [id]), { keep: true });
    const same = await save(DEV, slides(3, { image_path: `${alice}/glow.jpg` }));
    assert.equal(same.rows[0].status, 'approved');
    const changed = await save(DEV, slides(3, { image_path: `${alice}/glow.jpg` }), 'New caption');
    assert.equal(changed.rows[0].status, 'draft');
  });

  test('carousel photos: owners and integrators upload to their own folder only', async () => {
    const alice = await bizOf('Glow Studio');
    await as(DEV, () => db.query(`insert into storage.objects (bucket_id, name) values ('carousel-images', $1)`, [`${alice}/a.jpg`]));
    await assert.rejects(as(CARA, () => db.query(`insert into storage.objects (bucket_id, name) values ('carousel-images', $1)`, [`${alice}/b.jpg`])), /row-level security/);
    await assert.rejects(as(BOB, () => db.query(`insert into storage.objects (bucket_id, name) values ('carousel-images', $1)`, [`${alice}/c.jpg`])), /row-level security/);
  });

  test('voice profile and handle save through the function; front of house cannot change them', async () => {
    const alice = await bizOf('Glow Studio');
    await as(DEV, () => db.query('select public.save_instagram_profile($1, $2, $3, $4)', [alice, '@glow.studio', 'Warm and plain', ['One', ' ', 'Two']]), { keep: true });
    const p = await as(CARA, () => db.query('select instagram_handle, voice_guide, voice_samples from public.business_profile where business_id = $1', [alice]));
    assert.deepEqual(p.rows[0], { instagram_handle: 'glow.studio', voice_guide: 'Warm and plain', voice_samples: ['One', 'Two'] });
    await assert.rejects(as(CARA, () => db.query('select public.save_instagram_profile($1, $2, $3, $4)', [alice, 'x', '', []])), /Only the owner or a marketing integrator/);
    await assert.rejects(as(ALICE, () => db.query('select public.save_instagram_profile($1, $2, $3, $4)', [alice, 'not a handle!', '', []])), /check constraint/);
    await assert.rejects(as(ALICE, () => db.query(`update public.business_profile set voice_guide = 'x' where business_id = $1`, [alice])), /permission denied/);
  });

  test('saved Instagram drafts: members read, owners and integrators write', async () => {
    const alice = await bizOf('Glow Studio');
    await as(DEV, () => db.query(`insert into public.ig_drafts (business_id, kind, title, output) values ($1, 'reel', 'Winter reel', 'Script')`, [alice]), { keep: true });
    const read = await as(CARA, () => db.query('select title from public.ig_drafts where business_id = $1', [alice]));
    assert.deepEqual(read.rows.map((r) => r.title), ['Winter reel']);
    await assert.rejects(as(CARA, () => db.query(`insert into public.ig_drafts (business_id, kind, title, output) values ($1, 'reel', 'x', 'y')`, [alice])), /row-level security/);
    await assert.rejects(as(ALICE, () => db.query(`insert into public.ig_drafts (business_id, kind, title, output) values ($1, 'dm', 'x', 'y')`, [alice])), /check constraint/);
    const bob = await as(BOB, () => db.query('select 1 from public.ig_drafts where business_id = $1', [alice]));
    assert.equal(bob.rows.length, 0);
  });
});

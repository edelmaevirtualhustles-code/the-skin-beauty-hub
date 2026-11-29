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

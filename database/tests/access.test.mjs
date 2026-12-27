// Runs schema.sql and the migrations on an in-memory Postgres, then acts as a
// browser would: signed out, or signed in as an ordinary user.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const ROOT = new URL('../', import.meta.url);
const MIGRATIONS = readdirSync(new URL('migrations/', ROOT)).filter((f) => f.endsWith('.sql')).sort();
const sql = (path) => readFileSync(new URL(path, ROOT), 'utf8');

const ALICE = 'aaaaaaaa-0000-0000-0000-000000000001';
const BOB = 'bbbbbbbb-0000-0000-0000-000000000002';
const CAR = 'cccccccc-0000-0000-0000-000000000003';
const POLICY = 'dddddddd-0000-0000-0000-000000000004';

/** A database with the migrations up to `last`, one car and claim owned by Bob, and Supabase's default grants. */
async function database(last) {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE ROLE auth_admin;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA auth TO auth_admin; GRANT INSERT ON auth.users TO auth_admin;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
  await db.exec(sql('schema.sql'));
  for (const file of MIGRATIONS.filter((f) => f.slice(0, 3) <= last)) await db.exec(sql(`migrations/${file}`));
  await db.exec(`
    INSERT INTO auth.users (id, email) VALUES ('${ALICE}', 'alice@example.test'), ('${BOB}', 'bob@example.test');
    INSERT INTO vehicles (id, registration_number, make, model, manufacture_year) VALUES ('${CAR}', 'MH01AA0001', 'M', 'M', 2020);
    INSERT INTO ownership_history (vehicle_id, owner_profile_id, start_date) VALUES ('${CAR}', '${BOB}', '2024-01-01');
    INSERT INTO policies (id, policy_number, vehicle_id, policyholder_id, start_date, end_date)
      VALUES ('${POLICY}', 'P1', '${CAR}', '${BOB}', '2024-01-01', '2025-01-01');
    INSERT INTO claims (claim_number, policy_id, vehicle_id, status, estimated_repair_cost)
      VALUES ('C1', '${POLICY}', '${CAR}', 'SUBMITTED', 1000);`);
  return db;
}

async function as(db, role, user, query) {
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  await db.exec(`SET ROLE ${role}`);
  try {
    return (await db.query(query)).rows;
  } finally {
    await db.exec('RESET ROLE');
  }
}

const makeAdmin = `UPDATE profiles SET role = 'ADMIN' WHERE id = '${ALICE}' RETURNING role`;
const denied = /permission denied/;

test('before 005 the attack works, so this test would notice if it came back', async () => {
  const db = await database('004');
  assert.equal((await as(db, 'authenticated', ALICE, makeAdmin))[0].role, 'ADMIN');
  assert.equal((await as(db, 'authenticated', ALICE, 'SELECT * FROM claims')).length, 1);
});

test('latest migrations', async (t) => {
  const db = await database('999');
  const signedIn = (user, q) => as(db, 'authenticated', user, q);

  await t.test('a user cannot make themselves admin, or change their organisation', async () => {
    await assert.rejects(signedIn(ALICE, makeAdmin), denied);
    await assert.rejects(signedIn(ALICE, `UPDATE profiles SET organization_id = NULL WHERE id = '${ALICE}'`), denied);
    const { rows } = await db.query(`SELECT role FROM profiles WHERE id = '${ALICE}'`);
    assert.equal(rows[0].role, 'POLICYHOLDER');
  });

  await t.test('browsers hold no write permission on any table', async () => {
    const { rows } = await db.query(`
      SELECT r.rolname, c.relname, p.priv FROM pg_class c
      CROSS JOIN (VALUES ('anon'), ('authenticated')) r(rolname)
      CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) p(priv)
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v', 'm', 'p')
        AND has_table_privilege(r.rolname, c.oid, p.priv)`);
    assert.deepEqual(rows, []);
    const policies = await db.query(`SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND cmd <> 'SELECT'`);
    assert.deepEqual(policies.rows, []);
  });

  await t.test('an owner cannot approve their own claim', async () => {
    await assert.rejects(signedIn(BOB, `UPDATE claims SET status = 'APPROVED'`), denied);
  });

  await t.test('row-level reads still work: Bob sees his records, Alice sees none of them', async () => {
    for (const table of ['vehicles', 'policies', 'claims']) {
      assert.equal((await signedIn(BOB, `SELECT * FROM ${table}`)).length, 1, `Bob: ${table}`);
      assert.equal((await signedIn(ALICE, `SELECT * FROM ${table}`)).length, 0, `Alice: ${table}`);
    }
    assert.equal((await signedIn(ALICE, 'SELECT * FROM profiles')).length, 1);
  });

  await t.test('signed-out visitors can read nothing and call nothing', async () => {
    for (const table of ['profiles', 'claims', 'vehicles', 'integrity_log']) {
      await assert.rejects(as(db, 'anon', null, `SELECT * FROM ${table}`), denied, table);
    }
    const { rows } = await db.query(`
      SELECT p.proname FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace, 'private'::regnamespace)
        AND has_function_privilege('anon', p.oid, 'EXECUTE')`);
    assert.deepEqual(rows, []);
  });

  await t.test('no SECURITY DEFINER function is left callable in the public API', async () => {
    const { rows } = await db.query(`
      SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef
        AND has_function_privilege('authenticated', oid, 'EXECUTE')`);
    assert.deepEqual(rows, []);
  });

  await t.test('sign-up still creates a profile, and still cannot choose ADMIN', async () => {
    await as(db, 'auth_admin', null, `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('eeeeeeee-0000-0000-0000-000000000005', 'eve@example.test', '{"account_type":"ADMIN","role":"ADMIN"}'),
      ('ffffffff-0000-0000-0000-000000000006', 'fay@example.test', '{"account_type":"FLEET_OPERATOR","organization_name":"Fay Cabs"}')`);
    const { rows } = await db.query(`SELECT p.role, o.type FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id
      WHERE p.email IN ('eve@example.test', 'fay@example.test') ORDER BY p.email`);
    assert.deepEqual(rows, [{ role: 'POLICYHOLDER', type: null }, { role: 'FLEET_OPERATOR', type: 'FLEET_OPERATOR' }]);
  });

  await t.test('the API can still read, save and seal', async () => {
    const api = (q) => as(db, 'service_role', null, q);
    assert.equal((await api(`UPDATE claims SET status = 'APPROVED' RETURNING id`)).length, 1);
    await api(`INSERT INTO integrity_log (seq, vehicle_id, event_type, entity_id, data_hash, event_time, prev_hash, entry_hash)
      VALUES (1, 'v', 'CLAIM_CREATED', 'c', 'h', 't', repeat('0', 64), repeat('a', 64))`);
    await assert.rejects(api(`UPDATE integrity_log SET data_hash = 'x'`), /append-only/);
  });

  await t.test('tables added later start closed', async () => {
    await db.exec('CREATE TABLE later (id int)');
    await assert.rejects(signedIn(ALICE, 'SELECT * FROM later'), denied);
  });

  await t.test('005 can be applied twice', async () => {
    await db.exec(sql('migrations/005_lock_down_browser_access.sql'));
  });
});

test('006 makes reads faster without changing who sees what', async (t) => {
  const ORG = '99999999-0000-0000-0000-000000000009';
  // Alice joins an insurer, a workshop is given access, and an admin exists, so every kind of rule is exercised.
  const seed = `
    INSERT INTO organizations (id, name, type, org_type) VALUES ('${ORG}', 'Insurer', 'INSURER', 'INSURER'), ('99999999-0000-0000-0000-000000000008', 'Garage', 'GARAGE', 'GARAGE');
    INSERT INTO auth.users (id, email) VALUES ('11111111-0000-0000-0000-000000000001', 'admin@example.test'),
      ('22222222-0000-0000-0000-000000000002', 'garage@example.test'), ('33333333-0000-0000-0000-000000000003', 'nobody@example.test');
    UPDATE profiles SET role = 'ADMIN' WHERE email = 'admin@example.test';
    UPDATE profiles SET role = 'GARAGE', organization_id = '99999999-0000-0000-0000-000000000008' WHERE email = 'garage@example.test';
    UPDATE profiles SET role = 'INSURER', organization_id = '${ORG}' WHERE id = '${ALICE}';
    UPDATE policies SET organization_id = '${ORG}';
    INSERT INTO accidents (vehicle_id, accident_date) VALUES ('${CAR}', '2024-02-02');
    INSERT INTO consents (vehicle_id, requesting_org_id, owner_profile_id, valid_until)
      VALUES ('${CAR}', '99999999-0000-0000-0000-000000000008', '${BOB}', now() + interval '1 day');`;
  const before = await database('005');
  const after = await database('999');
  await before.exec(seed);
  await after.exec(seed);

  await t.test('each kind of user sees the same number of rows in every table', async () => {
    const tables = (await after.query(`SELECT DISTINCT tablename FROM pg_policies WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => r.tablename);
    assert.equal(tables.length, 16);
    const users = (await after.query('SELECT id, email FROM profiles ORDER BY email')).rows;
    let seen = 0;
    for (const user of users) {
      for (const table of tables) {
        const count = async (db) => (await as(db, 'authenticated', user.id, `SELECT count(*)::int AS n FROM ${table}`))[0].n;
        const [a, b] = [await count(before), await count(after)];
        assert.equal(b, a, `${user.email}: ${table}`);
        seen += b;
      }
    }
    assert.ok(seen > 20, `the comparison is not empty (${seen})`);
  });

  await t.test('no rule asks who the user is once per row', async () => {
    const { rows } = await after.query(`
      SELECT tablename FROM pg_policies WHERE schemaname = 'public'
        AND regexp_replace(qual, 'SELECT (auth\\.uid|private\\.get_user_role|private\\.get_user_org_id)\\(\\)', '', 'gi')
            ~ '(auth\\.uid|get_user_role|get_user_org_id)\\(\\)'`);
    assert.deepEqual(rows, []);
  });

  await t.test('every link between tables has an index', async () => {
    const { rows } = await after.query(`
      SELECT c.conrelid::regclass::text AS tbl, c.conname FROM pg_constraint c
      WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace AND NOT EXISTS (
        SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])`);
    assert.deepEqual(rows, []);
  });

  await t.test('006 can be applied twice', async () => {
    const rules = `SELECT policyname, qual FROM pg_policies WHERE schemaname = 'public' ORDER BY 1`;
    const once = (await after.query(rules)).rows;
    await after.exec(sql('migrations/006_faster_reads.sql'));
    assert.deepEqual((await after.query(rules)).rows, once);
  });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { fixture } from './preview-http-fixture.mjs';
import { gateway } from '../server/gateway.mjs';
import { accounts } from '../server/account.mjs';
import { secrets, ticket } from '../server/security.mjs';
import { summarise } from '../app/history.mjs';
import { example } from '../app/sample.mjs';
import { dataCopy } from '../app/data-copy.mjs';

test('data copies use pounds, readable dates and a strict allowlist', () => {
  const input = {
    plus: true,
    id: 'private',
    guard: 'private',
    sealed: 'private',
    freeUsage: null,
    reminders: [],
  };
  const copy = dataCopy(input, {
    email: 'test@example.org',
    displayName: 'Alex',
    target: 2027 * 12,
    cards: [
      {
        id: 1,
        name: 'Travel',
        payment: 12500,
        extra: 'private',
        alertDays: 3,
        emailAlert: true,
        rows: [
          {
            month: 2026 * 12 + 11,
            issued: 17,
            balance: 221245,
            purchaseRate: 199000,
            rateBasis: 1,
            dueDay: Date.UTC(2027, 0, 4) / 86400000,
            unexpected: 'private',
          },
        ],
      },
    ],
  });
  assert.equal(copy.targetMonth, '2027-01');
  assert.equal(copy.reminderEmail, 'test@example.org');
  assert.equal(copy.cards[0].monthlyPayment, 125);
  const row = copy.cards[0].statements[0];
  assert.equal(row.statementDate, '2026-12-17');
  assert.equal(row.dueDate, '2027-01-04');
  assert.equal(row.closingBalance, 2212.45);
  assert.equal(row.purchaseRatePercent, 19.9);
  assert.doesNotMatch(JSON.stringify(copy), /private/);
  assert.equal(dataCopy({ ...input, plus: false }, copy).cards, undefined);
});

test(
  'Free and Plus export, recent proof, account isolation, erasure and inactivity',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const url = process.env.SC_TEST_URL;
    assert.equal(new URL(url).hostname, '127.0.0.1');
    const db = postgres(url, { prepare: false });
    t.after(() => db.end());
    const server = await fixture();
    t.after(server.stop);
    const { rpc } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    const keys = secrets(ticket(), ticket()),
      mail = new Map();
    const api = accounts({ rpc, keys, send: async (email, pin) => mail.set(email, pin), allowPlus: true });
    const email = () => ticket().slice(0, 12) + '@example.org';
    async function login(address) {
      const { nonce } = await api.start(address, ticket(), true);
      const code = mail.get(address);
      let token = await api.verify(address, code, nonce, true);
      let guard = keys.tag('guard', token);
      const run = async (action, values = {}) => {
        const next = action === 'enable' ? ticket() : null;
        const result = await api.run(token, { action, guard, ...values }, next);
        if (next) {
          token = next;
          guard = result.guard;
        }
        return result;
      };
      return { run, session: () => keys.tag('ticket', token), addr: keys.tag('email', address) };
    }
    const user = email(),
      a = await login(user),
      other = await login(email());
    const row = summarise(example);
    const { lastVerifiedAt, inactiveAt } = await a.run('status');
    assert.equal(new Date(inactiveAt).getUTCFullYear() - new Date(lastVerifiedAt).getUTCFullYear(), 1);
    await a.run('check', { fingerprint: ticket() });
    const free = (await a.run('export')).copy;
    assert.equal(free.freeUsage.uploads, 1);
    assert.equal(free.freeUsage.distinctStatements, 1);
    assert.equal(free.cards, undefined);
    await assert.rejects(a.run('erase', { confirm: 'DELETE', guard: 'wrong' }), { status: 409 });
    await assert.rejects(a.run('erase'), { status: 400 });
    await assert.rejects(a.run('export', { guard: 'wrong' }), { status: 409 });
    await a.run('enable', { consent: true });
    await a.run('add', { row, card: 1, version: 0 });
    const [{ id }] = await db`select id from statement_preview.members where address=${a.addr}`;
    const event = ticket();
    await db`insert into statement_preview.payment_mail(owner_id,event_key,send_day,sealed)
 values(${id},${event},(now() at time zone 'Europe/London')::date-date '1970-01-01'+1,repeat('x',60))`;
    await db`insert into statement_preview.payment_mail(owner_id,event_key,send_day,sent_at)
 values(${id},${ticket()},(now() at time zone 'Europe/London')::date-date '1970-01-01',now())`;
    const plus = (await a.run('export')).copy;
    assert.equal(plus.cards[0].statements[0].closingBalance, row.balance / 100);
    assert.equal(plus.reminderDeliveries.length, 2);
    assert.equal(plus.freeUsage.uploads, 1);
    assert.doesNotMatch(JSON.stringify(plus), /[0-9a-f]{64}|guard|sealed|ticket/);
    const otherCopy = (await other.run('export', { id, address: a.addr })).copy;
    assert.equal(otherCopy.plan, 'Free');
    assert.equal(otherCopy.freeUsage, null);
    await db`update statement_preview.sessions set expires=now()+interval '11 hours' where ticket=${a.session()}`;
    const newer = await login(user);
    await assert.rejects(a.run('erase', { confirm: 'DELETE' }), { status: 428 });
    const pending = await api.start(user, ticket());
    const results = await Promise.allSettled([
      newer.run('erase', { confirm: 'DELETE', address: other.addr }),
      a.run('names', { version: 1, displayName: 'Alex', entries: [{ id: 1, name: 'Everyday' }] }),
    ]);
    assert.deepEqual(results[0].value, { deleted: true });
    await assert.rejects(a.run('status'), { status: 401 });
    await assert.rejects(newer.run('export'), { status: 401 });
    await assert.rejects(api.verify(user, mail.get(user), pending.nonce), { status: 401 });
    for (const name of ['members', 'sessions', 'challenges', 'vault', 'limits', 'payment_mail']) {
      const byAddress = ['members', 'sessions', 'challenges'].includes(name);
      const rows =
        await db`select 1 from statement_preview.${db(name)} where ${db(byAddress ? 'address' : 'owner_id')}=${byAddress ? a.addr : id}`;
      assert.equal(rows.length, 0, name);
    }
    assert.equal((await other.run('status')).signedIn, true);
    assert.deepEqual(await other.run('erase', { confirm: 'DELETE' }), { deleted: true });
    const stale = email(),
      old = await login(stale);
    await old.run('enable', { consent: true });
    await old.run('add', { card: 1, row, version: 0 });
    await db`update statement_preview.members set last_verified_at=now()-interval '13 months' where address=${old.addr}`;
    const request = await api.start(stale, ticket());
    await assert.rejects(api.verify(stale, mail.get(stale), ticket()), { status: 401 });
    assert.equal(
      (await db`select plus from statement_preview.members where address=${old.addr}`)[0].plus,
      true,
    );
    const raw = await api.verify(stale, mail.get(stale), request.nonce);
    const fresh = {
      addr: old.addr,
      run: (action, values) => api.run(raw, { action, guard: keys.tag('guard', raw), ...values }),
    };
    assert.equal((await fresh.run('status')).plus, false);
    assert.equal(typeof mail.get(stale), 'string');
    assert.equal((await fresh.run('status')).left, 3);
    await assert.rejects(old.run('status'), { status: 401 });
    await db.begin(async (tx) => {
      const [rule] =
        await tx`select statement_preview.deadline('2024-02-29 12:00Z')='2025-02-28 12:00Z'::timestamptz as leap,
   has_function_privilege('anon','statement_preview.cleanup_inactive()','EXECUTE') as public_job`;
      assert.equal(rule.leap, true);
      assert.equal(rule.public_job, false);
      await tx`update statement_preview.members set last_verified_at=now()-interval '13 months' where address=${fresh.addr}`;
      const [result] = await tx`select statement_preview.cleanup_inactive() as n`;
      assert.ok(result.n >= 1);
      assert.equal((await tx`select 1 from statement_preview.members where address=${fresh.addr}`).length, 0);
      assert.equal((await tx`select statement_preview.cleanup_inactive() as n`)[0].n, 0);
    });
    await assert.rejects(fresh.run('status'), { status: 401 });
  },
);

test('export matches the in-app reminder default, explicit Off and custom timings', () => {
  const cards = [{}, { alertDays: 0 }, { alertDays: 9 }].map((settings, i) => ({
    id: i + 1, rows: [], ...settings,
  }));
  const copy = dataCopy({ plus: true }, cards);
  assert.deepEqual(copy.cards.map((card) => card.reminderDaysBefore), [3, 0, 9]);
  assert.ok(copy.cards.every((card) => !card.emailReminders));
});

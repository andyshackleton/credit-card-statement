import { fixture } from './preview-http-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { gateway } from '../server/gateway.mjs';
import { accounts } from '../server/account.mjs';
import { secrets, ticket } from '../server/security.mjs';
import { summarise } from '../app/history.mjs';
import { example } from '../app/sample.mjs';

// Disposable, local Postgres only. Never run these fixtures against the hosted preview.
test(
  'email challenges, free checks, consent and isolated history on Postgres',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const url = process.env.SC_TEST_URL;
    assert.equal(new URL(url).hostname, '127.0.0.1');
    const server = await fixture();
    t.after(server.stop);
    const db = postgres(url, { max: 5, prepare: false });
    t.after(() => db.end());
    const keys = secrets(ticket(), ticket()),
      mail = new Map();
    const { rpc, ready } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    assert.equal(await ready(), true);
    await assert.rejects(rpc({ op: 'ready' }, ticket()), { status: 403 });
    const opts = { rpc, keys, send: async (email, code) => mail.set(email, code) };
    const api = accounts({ ...opts, allowPlus: true });
    const email = ticket().slice(0, 20) + '@example.org',
      other = 'other' + email;
    const { nonce } = await api.start(email, 'local', true);
    const pin = mail.get(email);
    assert.match(pin, /^\d{8}$/);
    await assert.rejects(api.verify(email, ticket(), nonce, true), { status: 400 });
    await assert.rejects(api.start(email, 'local'), { status: 429 });
    await assert.rejects(api.verify(email, pin, ticket(), true), { status: 401 });
    await assert.rejects(api.verify(email, pin === '12345678' ? '12345679' : '12345678', nonce, true), {
      status: 401,
    });
    const results = await Promise.allSettled([
      api.verify(email, pin, nonce, true),
      api.verify(email, pin, nonce, true),
    ]);
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
    let token = results.find((x) => x.status === 'fulfilled').value;
    let { guard } = await api.run(token, { action: 'status' });
    assert.equal(api.validVisit(token, guard), true);
    assert.equal(api.validVisit(token), false);
    const run = (action, fields = {}) => api.run(token, { action, guard, ...fields });
    async function authorise() {
      const { nonce } = await api.start(email, 'local', true);
      const code = mail.get(email);
      assert.match(code, /^\d{8}$/);
      token = await api.verify(email, code, nonce, true);
      guard = (await run('status')).guard;
    }
    await assert.rejects(run('reminder', { card: 1, days: 3 }), { status: 403 });
    await assert.rejects(run('plan'), { status: 403 });
    await assert.rejects(run('names'), { status: 403 });
    await assert.rejects(run('add'), { status: 403 });
    await assert.rejects(run('import', { card: 1, rows: [] }), { status: 403 });
    await assert.rejects(run('enable'), { status: 403 });
    await assert.rejects(accounts(opts).run(token, { action: 'enable', guard, consent: true }), {
      status: 403,
    });
    const fingerprint = ticket();
    const concurrent = await Promise.allSettled([1, 2].map(() => run('check', { fingerprint })));
    assert.equal(concurrent.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(concurrent.find((x) => x.status === 'rejected').reason.status, 428);
    assert.equal((await run('status')).left, 2);
    await authorise();
    const repeat = await run('check', { fingerprint });
    assert.equal(repeat.left, 2);
    assert.equal(repeat.uploads, 2);
    await assert.rejects(run('check', { fingerprint }), { status: 428 });
    for (const left of [1, 0]) {
      await authorise();
      assert.equal((await run('check', { fingerprint: ticket() })).left, left);
    }
    await authorise();
    await assert.rejects(run('check', { fingerprint: ticket() }), { status: 429 });
    assert.equal((await run('status')).uploads, 4);
    assert.equal((await run('status')).left, 0);
    const replacement = ticket();
    const upgraded = await api.run(token, { action: 'enable', guard, consent: true }, replacement);
    await assert.rejects(run('status'), { status: 401 });
    token = replacement;
    guard = upgraded.guard;
    const row = summarise(example);
    const a = await run('add', { card: 1, row, version: 0 });
    assert.equal(a.version, 1);
    await assert.rejects(run('add', { card: 2, row, version: 0 }), { status: 409 });
    assert.equal(
      (await run('edit', { version: 1, card: 1, rows: [row], payment: 25000 })).cards[0].payment,
      25000,
    );
    await db.begin(async (tx) => {
      await tx`set local role anon`;
      const [grants] = await tx`select has_schema_privilege('statement_preview','USAGE') as schema_access,
      has_table_privilege((select oid from pg_class where relname='vault' and relnamespace=(select oid from pg_namespace where nspname='statement_preview')),'select') as direct_read,
      has_function_privilege('authenticated','public.statement_check_preview_v1(jsonb)','execute') as authenticated_exec,
      has_function_privilege('service_role','public.statement_check_preview_v1(jsonb)','execute') as service_exec`;
      assert.deepEqual(Object.values(grants), [false, false, false, false]);
    });
    const [{ sealed, id }] =
      await db`select sealed,id from statement_preview.members m join statement_preview.vault v on v.owner_id=m.id where m.address=${keys.tag('email', email)}`;
    assert.ok(!sealed.includes('payment'));
    assert.equal(keys.open(id, 2, sealed)[0].payment, 25000);
    const { nonce: bnonce } = await api.start(other, 'ip2'),
      b = await api.verify(other, mail.get(other), bnonce);
    await assert.rejects(
      api.run(b, { action: 'check', fingerprint, guard: (await api.run(b, { action: 'status' })).guard }),
      { status: 428 },
    );
    await assert.rejects(api.run(b, { action: 'enable', guard, consent: true }), { status: 409 });
    const otherSession = await api.run(b, { action: 'status' });
    assert.equal(otherSession.left, 3);
    const nextB = ticket();
    assert.deepEqual(
      (await api.run(b, { action: 'enable', guard: otherSession.guard, consent: true }, nextB)).cards,
      [],
    );
    // Neither the calling client nor an account argument can select someone else's owner ID.
    const isolated = await rpc({
      op: 'status',
      session: keys.tag('ticket', nextB),
      id,
      owner_id: id,
      address: keys.tag('email', email),
    });
    assert.notEqual(isolated.id, id);
    assert.equal(isolated.version, 0);
    assert.equal(isolated.sealed, null);
    const saves = await Promise.allSettled(
      [1, 2].map(() => run('edit', { version: 2, card: 1, rows: [row], payment: 22000 })),
    );
    assert.equal(saves.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(saves.find((x) => x.status === 'rejected').reason.status, 409);
    assert.equal((await run('status')).cards[0].rows[0].balance, row.balance);
    await assert.rejects(run('reminder', { card: 1, days: 31, version: 3 }), { status: 400 });
    await run('reminder', { card: 1, days: 7, version: 3 });
    const restored = (await run('status')).cards[0];
    assert.equal(restored.alertDays, 7);
    assert.equal(restored.rows[0].dueDay, row.dueDay);
    await assert.rejects(run('reminder', { card: 1, days: 4, version: 3 }), { status: 409 });
    await run('names', { version: 4, displayName: 'Alex', entries: [{ id: 1, name: 'Travel' }] });
    const scenario = { version: 5, target: 2027 * 12 + 8, entries: [{ id: 1, payment: 41234 }] };
    await assert.rejects(run('plan', { ...scenario, target: 'invalid' }), { status: 400 });
    await run('plan', scenario);
    await assert.rejects(run('plan', scenario), { status: 409 });
    const state = await run('status');
    assert.equal(state.displayName, 'Alex');
    assert.equal(state.target, scenario.target);
    assert.equal(state.cards[0].name, 'Travel');
    assert.equal(state.cards[0].payment, 41234);
    assert.equal(state.cards[0].alertDays, 7);
    const cleared = await run('remove', { card: 1, version: 6 });
    assert.deepEqual(cleared.cards, []);
    assert.equal(cleared.target, undefined);
    const groups = [1, 2, 3].map((card) => ({ card, rows: [{ ...row, balance: card * 1000 }] }));
    await assert.rejects(
      run('import', { version: cleared.version, groups: [...groups, { card: 4, rows: [] }] }),
      { status: 400 },
    );
    assert.deepEqual((await run('status')).cards, []);
    const imported = await run('import', { version: cleared.version, groups });
    assert.equal(imported.version, cleared.version + 1);
    assert.equal(imported.cards.length, 3);
    await assert.rejects(run('import', { version: cleared.version, groups }), { status: 409 });
    assert.deepEqual((await run('status')).cards, imported.cards);
    await run('logout');
    await assert.rejects(run('status'), { status: 401 });
  },
);
test(
  'upload approvals expire, cannot come from sign-in and reset counts on the next UK month',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const server = await fixture();
    t.after(server.stop);
    const db = postgres(process.env.SC_TEST_URL);
    t.after(() => db.end());
    const keys = secrets(ticket(), ticket());
    const { rpc } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    const email = ticket().slice(0, 18) + '@example.org';
    let proof;
    const api = accounts({
      rpc,
      keys,
      send: async (_, sent) => {
        proof = sent;
      },
    });
    async function start(upload) {
      const { nonce } = await api.start(email, 'local-reset', upload);
      await assert.rejects(api.verify(email, proof, nonce, !upload), { status: 401 });
      const token = await api.verify(email, proof, nonce, upload);
      await assert.rejects(api.verify(email, proof, nonce, upload), { status: 401 });
      const status = await api.run(token, { action: 'status' });
      return {
        token,
        status,
        check: () => api.run(token, { action: 'check', guard: status.guard, fingerprint: ticket() }),
      };
    }
    const login = await start(false);
    await assert.rejects(login.check(), { status: 428 });
    const stale = await start(true);
    await db`update statement_preview.sessions set check_until=now()-interval '1 minute' where ticket=${keys.tag('ticket', stale.token)}`;
    await assert.rejects(stale.check(), { status: 428 });
    const valid = await start(true);
    assert.equal(valid.status.uploads, 0);
    assert.equal((await valid.check()).uploads, 1);
    await db`update statement_preview.limits set period=period-interval '1 month' where owner_id=(select id from statement_preview.members where address=${keys.tag('email', email)})`;
    const next = await start(true);
    assert.equal(next.status.left, 3);
    assert.equal(next.status.uploads, 0);
    const saved = await next.check();
    assert.equal(saved.left, 2);
    assert.equal(saved.uploads, 1);
    // Resuming an in-memory report only checks the session. It must not grant a new upload.
    for (let i = 0; i < 2; i++) {
      const resumed = await api.run(next.token, { action: 'status', guard: saved.guard });
      assert.equal(resumed.guard, saved.guard);
      assert.equal(resumed.uploads, 1);
      assert.equal(resumed.left, 2);
    }
    await assert.rejects(next.check(), { status: 428 });
    await api.run(next.token, { action: 'logout' });
    await assert.rejects(api.run(next.token, { action: 'status' }), { status: 401 });
  },
);

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accounts } from '../server/account.mjs';
import { trial, trialOwner } from '../server/trial.mjs';
import { secrets, ticket } from '../server/security.mjs';
import { sampleAccount, sampleToday } from '../app/portfolio.mjs';
import { todayUK } from '../app/reminders.mjs';

const owner = 'owner@example.org';
const env = {
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'preview/statement-check-02a',
  SC_TRIAL_OWNER: owner,
};

test('trial is disabled without a single configured address on the exact preview branch', () => {
  assert.equal(trialOwner(env), owner);
  for (const override of [
    { VERCEL_ENV: 'production' },
    { VERCEL_GIT_COMMIT_REF: 'main' },
    { SC_TRIAL_OWNER: '' },
    { SC_TRIAL_OWNER: owner + ',another@example.org' },
    { SC_TRIAL_OWNER: undefined },
  ])
    assert.equal(trialOwner({ ...env, ...override }), null);
});

test('private results require a verified owner visit, Plus and matching revision, including on upgrade', async () => {
  const keys = secrets(ticket(), ticket());
  const sessions = new Map();
  const challenges = new Map();
  const mail = new Map();
  const cards = sampleAccount().cards;
  const now = new Date(todayUK() * 86400000);
  for (const c of cards)
    c.rows = [
      {
        ...c.rows.at(-1),
        month: now.getUTCFullYear() * 12 + now.getUTCMonth(),
        issued: now.getUTCDate(),
        dueDay: todayUK() + 10,
      },
    ];
  const sealed = keys.seal('fixture', 1, cards);
  const rpc = async (p) => {
    if (p.op === 'start') {
      challenges.set(p.address, p.proof);
      return { ok: true };
    }
    if (p.op === 'verify') {
      if (challenges.get(p.address) !== p.proof) return { error: 'code' };
      challenges.delete(p.address);
      sessions.set(p.session, false);
      return { ok: true };
    }
    if (!sessions.has(p.session)) return { error: 'session' };
    if (p.op === 'logout') {
      sessions.delete(p.session);
      return { ok: true };
    }
    if (p.op === 'enable') {
      sessions.delete(p.session);
      sessions.set(p.replacement, true);
    } else assert.equal(p.op, 'status'); // No save or other side effect.
    return { id: 'fixture', plus: sessions.get(p.replacement ?? p.session), version: 1, sealed };
  };
  const service = accounts({
    rpc,
    keys,
    owner,
    allowPlus: true,
    send: async (email, pin) => mail.set(email, pin),
  });
  const request = { action: 'trial', ids: [1, 2], amount: '375', version: 1 };
  async function activate(email) {
    const { nonce } = await service.start(email, 'fixture');
    const pin = mail.get(email);
    await assert.rejects(service.signIn(email, pin === '00000000' ? '00000001' : '00000000', nonce), {
      status: 401,
    });
    const { raw, profile } = await service.signIn(email, pin, nonce);
    assert.equal(profile.plus, false);
    assert.equal(profile.trialSetup, email === owner ? true : undefined);
    assert.ok(!profile.privateTrial);
    await assert.rejects(service.run(raw, { action: 'enable', guard: profile.guard }, ticket()), {
      status: 403,
    });
    await assert.rejects(service.run(raw, { ...request, guard: profile.guard }), { status: 403 });
    const token = ticket();
    const plus = await service.run(raw, { action: 'enable', guard: profile.guard, consent: true }, token);
    assert.equal(plus.trialSetup, undefined);
    assert.equal(plus.plus, true);
    const refreshed = await service.run(token, { action: 'status', guard: plus.guard });
    assert.deepEqual(refreshed, plus);
    assert.ok(service.validVisit(token, plus.guard));
    assert.ok(!service.validVisit(token, profile.guard));
    return { token, ...plus };
  }
  const member = await activate('owner+alias@example.org');
  assert.ok(!member.privateTrial);
  await assert.rejects(
    service.run(member.token, { ...request, guard: member.guard, email: owner, privateTrial: true }),
    { status: 403 },
  );
  const user = await activate(owner);
  assert.equal(user.privateTrial, true);
  assert.ok(!service.validVisit(member.token, user.guard));
  const body = { ...request, guard: user.guard };
  await assert.rejects(service.run(member.token, body), { status: 409 });
  await assert.rejects(service.run(user.token, { ...body, version: 0 }), { status: 409 });
  const { outcomes } = await service.run(user.token, { ...body, cards: [], owner: 'other' });
  assert.deepEqual(
    outcomes.map((r) => r.method),
    ['snowball', 'avalanche'],
  );
  for (const outcome of outcomes) {
    assert.equal(
      outcome.debts.reduce((s, d) => s + d.firstPayment, 0),
      37500,
    );
    assert.equal(outcome.debts.length, 2);
  }
  assert.ok(!accounts({ rpc, keys }).validVisit(user.token, user.guard));
  await service.run(user.token, { action: 'logout', guard: user.guard });
  await assert.rejects(service.run(user.token, body), { status: 401 });
});

test('trial rejects missing, stale, duplicate, mixed-rate and mismatched data and invalid budgets', () => {
  const cards = sampleAccount().cards;
  for (const ids of [[1], [1, 1], [1, 4], null]) assert.ok(trial(cards, ids, '300', sampleToday).error);
  for (const amount of ['0', '1', '20.001', -1, null])
    assert.ok(trial(cards, [1, 2], amount, sampleToday).error);
  assert.ok(trial(cards, [1, 2], '300', sampleToday + 90).error);
  assert.ok(trial(cards, [1, 2], '300', sampleToday - 1).error);
  for (const fields of [
    { planType: 2 },
    { rateCheck: undefined },
    { minimum: null },
    { purchaseRate: 0 },
    { month: 1 },
  ]) {
    const changed = structuredClone(cards);
    Object.assign(changed[1].rows.at(-1), fields);
    assert.ok(trial(changed, [1, 2], '300', sampleToday).error);
  }
});

import { trial } from './trial.mjs';
import { dataCopy } from '../app/data-copy.mjs';
import { mailJobs } from './payment-mail.mjs';
import { historyChange, nickname } from '../app/records.mjs';
import { code, normalise, ticket, same } from './security.mjs';

export class AccountError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValue(test, message = 'Check the details and try again.', status = 400) {
  if (!test) throw new AccountError(status, message);
}
const validToken = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const expired = 'Your session has expired. Sign in again to continue.';
const invalid = 'That code is incorrect or has expired. Try the latest code or request a new one.';
const stale = 'Your history changed in another tab. Refresh before saving.';
const errors = {
  recent: [
    428,
    'For your protection, sign out and sign in again, then delete your account within 10 minutes.',
  ],
  address: [403, 'Use your verified sign-in address for payment reminders.'],
  proof: [428, 'Choose your PDF again to request a fresh code.'],
  session: [401, expired],
  code: [401, invalid],
  conflict: [409, stale],
  tier: [403, 'Plus is required to save history.'],
  limit: [429, 'Please wait before asking for another code.'],
  quota: [429, 'All three checks used. Reopen a checked PDF or try again next month.'],
  invalid: [400, 'Check the details and try again.'],
};
export function accounts({ rpc, keys, send, allowPlus = false, prepareMail, owner = null }) {
  const { tag, seal, open } = keys;
  async function call(payload) {
    const result = await rpc(payload);
    if (result.error) {
      const failure = Object.hasOwn(errors, result.error) ? errors[result.error] : null;
      if (!failure) throw Error('Unrecognised response');
      throw new AccountError(...failure);
    }
    return result;
  }
  async function start(addressInput, ip, upload = false) {
    const email = normalise(addressInput);
    requireValue(email, 'Enter a valid email address.');
    const address = tag('email', email),
      nonce = ticket(),
      pin = code(),
      proof = tag('code', address, nonce, pin, upload);
    const challenge = {
      address,
      proof,
      // The deployed preview RPC selects this second field for new addresses.
      // Both paths store only the same single-use, browser-bound code proof.
      linkProof: proof,
      nonce: tag('nonce', nonce),
    };
    const response = await call({
      op: 'start',
      ...challenge,
      buckets: [tag('network', ip), tag('hour', address), tag('minute', address)],
    });
    if (!response.ok) throw Error('Unable to start verification');
    try {
      await send(email, pin, upload);
    } catch {
      await call({ op: 'cancel', ...challenge });
      throw new AccountError(503, 'We couldn’t send the email. Please try again in a minute.');
    }
    return { nonce };
  }
  async function verify(addressInput, pin, nonce, upload = false) {
    const email = normalise(addressInput);
    requireValue(email && validToken(nonce) && typeof pin === 'string' && /^\d{8}$/.test(pin), invalid);
    const address = tag('email', email),
      raw = ticket();
    const result = await call({
      op: 'verify',
      address,
      nonce: tag('nonce', nonce),
      proof: tag('code', address, nonce, pin, upload),
      session: tag('ticket', raw),
      upload,
      minuteBucket: tag('minute', address),
    });
    requireValue(result.ok === true, invalid, 401);
    return raw;
  }
  // Only successful email verification can issue the owner variant of the visit guard.
  const ownerGuard = (token) => owner && tag('private-trial', token, owner);
  async function signIn(address, pin, nonce, upload) {
    const raw = await verify(address, pin, nonce, upload);
    const guard = owner && normalise(address) === owner ? ownerGuard(raw) : tag('guard', raw);
    return { raw, profile: await run(raw, { action: 'status', guard }) };
  }
  async function run(token, body, replacement) {
    requireValue(validToken(token), expired, 401);
    const session = tag('ticket', token),
      privateVisit = !!owner && same(ownerGuard(token), body.guard),
      guard = privateVisit ? ownerGuard(token) : tag('guard', token);
    const { action } = body;
    if (action === 'logout') {
      await call({ op: 'logout', session });
      return { signedIn: false };
    }
    if (action !== 'status')
      requireValue(same(guard, body.guard), 'The signed-in account changed. Please refresh.', 409);
    if (action === 'erase') {
      requireValue(body.confirm === 'DELETE', 'Type DELETE to confirm.');
      const erased = await call({ op: 'erase', session, confirm: body.confirm });
      if (erased.deleted !== true) throw Error('Deletion not confirmed');
      return { deleted: true };
    }
    if (action === 'trial') requireValue(privateVisit, 'Private trial unavailable.', 403);
    const write = ['add', 'import', 'edit', 'remove', 'reminder', 'plan', 'names'].includes(action);
    requireValue(write || ['status', 'enable', 'check', 'resume', 'export', 'trial'].includes(action));
    if (action === 'enable')
      requireValue(allowPlus && body.consent === true, 'Plus preview access is unavailable.', 403);
    if (action === 'enable') requireValue(validToken(replacement));
    let state = await call(
      action === 'enable'
        ? { op: 'enable', session, consent: true, replacement: tag('ticket', replacement) }
        : { op: action === 'export' ? 'export' : 'status', session },
    );
    if (!state.id || typeof state.plus !== 'boolean') throw Error('Missing account');
    const { id, plus } = state;
    if (action === 'export') {
      if (!state.inactiveAt || !state.lastVerifiedAt) throw Error('Account details unavailable');
      const saved = plus && state.version > 0 ? open(id, state.version, state.sealed) : [];
      return { copy: dataCopy(state, saved) };
    }
    const result = {
      lastVerifiedAt: state.lastVerifiedAt,
      inactiveAt: state.inactiveAt,
      signedIn: true,
      guard:
        action === 'enable' ? (privateVisit ? ownerGuard(replacement) : tag('guard', replacement)) : guard,
      ...(privateVisit && plus && { privateTrial: true }),
      plus,
      canEnable: allowPlus,
    };
    if (!plus) {
      requireValue(['status', 'check'].includes(action), 'Plus is required to save history.', 403);
      if (action === 'check') {
        requireValue(validToken(body.fingerprint));
        state = await call({ op: 'check', session, marker: tag('checked', id, body.fingerprint) });
      }
      return {
        ...result,
        // Offer setup after verification. Only explicit consent can enable saved history.
        ...(privateVisit && allowPlus && { trialSetup: true }),
        left: state.left,
        reset: state.reset,
        uploads: state.uploads,
      };
    }
    requireValue(action !== 'check', stale, 409);
    let { version, sealed } = state;
    if (!Number.isSafeInteger(version) || version < 0 || version > 0 !== Boolean(sealed))
      throw Error('Invalid history state');
    const history = sealed ? open(id, version, sealed) : [];
    let cards = Array.isArray(history) ? history : history.cards;
    if (action === 'trial') {
      requireValue(body.version === version, stale, 409);
      const result = trial(cards, body.ids, body.amount);
      if (result.error) throw new AccountError(400, result.error);
      return result;
    }
    let { email, displayName, target } = history;
    const existing = action === 'reminder' && cards.find((c) => c.id === body.card);
    if (write) {
      requireValue(body.version === version, stale, 409);
      try {
        cards = historyChange(cards, body);
        if (action === 'names') displayName = nickname(body.displayName);
        if (action === 'plan') {
          if (
            body.target !== null &&
            (!Number.isInteger(body.target) || body.target < 24000 || body.target > 25800)
          )
            throw Error('Check your target month.');
          target = body.target;
        }
        if (!cards.length) target = undefined;
      } catch (e) {
        throw new AccountError(
          400,
          /^(The closing|[A-Z][a-z]{2} 20|Choose |Check |This card|Invalid )/.test(e.message)
            ? e.message
            : 'Check the statement figures.',
        );
      }
      if (
        action === 'reminder' &&
        body.emailAlert === true &&
        (!existing?.emailAlert || (body.dueAlert === true && !existing.dueAlert))
      ) {
        requireValue(body.emailConsent === true, 'Confirm email reminders first.');
        email ||= normalise(body.email);
        requireValue(email, 'Sign in again to enable email reminders.');
        try {
          await prepareMail();
        } catch {
          throw new AccountError(
            503,
            'Email reminders are unavailable. Your previous settings are unchanged.',
          );
        }
      }
      if (!cards.some((c) => c.emailAlert)) email = undefined;
      const encrypted = seal(
        id,
        version + 1,
        email || displayName || target ? { cards, email, displayName, target } : cards,
      );
      requireValue(encrypted.length <= 1048576, 'The preview history is full. Remove an older month first.');
      // Updating the revision is conditional inside the database transaction.
      const saved = await call({
        op: 'save',
        session,
        version,
        sealed: encrypted,
        ...mailJobs(keys, id, cards, email),
      });
      if (!saved.ok || saved.version !== version + 1) throw Error('Save not confirmed');
      version = saved.version;
    }
    return { ...result, version, cards, ...(displayName && { displayName }), ...(target && { target }) };
  }
  return {
    start,
    verify,
    signIn,
    run,
    validVisit: (token, guard) =>
      validToken(token) && (same(tag('guard', token), guard) || same(ownerGuard(token), guard)),
  };
}

import { historyChange } from '../app/records.mjs';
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
const retry = 'Please wait before asking for another code.';
const expired = 'Your session has expired. Sign in again to continue.';
const invalid = 'That code is incorrect or has expired. Check your latest email or request another code.';

async function throttle(tx, bucket, max, seconds) {
  await tx`select set_config('sc.bucket',${bucket},true)`;
  const result = await tx`insert into statement_preview.throttle as t (bucket,hits,expires)
 values (${bucket},1,now()+make_interval(secs=>${seconds}))
 on conflict(bucket) do update set hits=t.hits+1 where t.hits<${max} returning hits`;
  requireValue(result.length, retry, 429);
}

export function accounts({ db, keys, send, allowPlus = false }) {
  const { tag, seal, open } = keys;
  async function start(addressInput, ip) {
    const email = normalise(addressInput);
    requireValue(email, 'Enter a valid email address.');
    const address = tag('email', email),
      nonce = ticket(),
      pin = code();
    const proof = tag('code', address, nonce, pin);
    await db.begin(async (tx) => {
      await tx`delete from statement_preview.throttle where expires<=now()`;
      await tx`delete from statement_preview.challenges where expires<=now()`;
      await tx`delete from statement_preview.sessions where expires<=now()`;
      await throttle(tx, tag('network', ip), 20, 3600);
      await throttle(tx, tag('hour', address), 5, 3600);
      await throttle(tx, tag('minute', address), 1, 60);
      await tx`select set_config('sc.address',${address},true)`;
      await tx`insert into statement_preview.challenges(address,proof,nonce,expires)
       values(${address},${proof},${tag('nonce', nonce)},now()+interval '10 minutes')
       on conflict(address) do update set proof=excluded.proof,nonce=excluded.nonce,attempts=0,expires=excluded.expires`;
    });
    try {
      await send(email, pin);
    } catch {
      await db.begin(async (tx) => {
        await tx`select set_config('sc.address',${address},true)`;
        await tx`delete from statement_preview.challenges where address=${address} and proof=${proof}`;
      });
      throw new AccountError(503, 'We couldn’t send the email. Please try again in a minute.');
    }
    return nonce;
  }
  async function verify(addressInput, pin, nonce) {
    const email = normalise(addressInput);
    requireValue(email && validToken(nonce) && typeof pin === 'string' && /^\d{8}$/.test(pin), invalid);
    const address = tag('email', email);
    const token = await db.begin(async (tx) => {
      await tx`select set_config('sc.address',${address},true)`;
      // Increment within the transaction, including on wrong guesses. Only one request can consume a code.
      const [item] = await tx`update statement_preview.challenges set attempts=attempts+1
      where address=${address} and nonce=${tag('nonce', nonce)} and expires>now() and attempts<5 returning proof`;
      if (!item || !same(item.proof, tag('code', address, nonce, pin))) return null;
      await tx`delete from statement_preview.challenges where address=${address}`;
      await tx`insert into statement_preview.members(address) values (${address}) on conflict do nothing`;
      const raw = ticket(),
        session = tag('ticket', raw);
      await tx`select set_config('sc.ticket',${session},true)`;
      await tx`insert into statement_preview.sessions(ticket,address,expires) values(${session},${address},now()+interval '12 hours')`;
      return raw;
    });
    requireValue(token, invalid, 401);
    return token;
  }
  async function run(token, body) {
    requireValue(validToken(token), expired, 401);
    const session = tag('ticket', token),
      guard = tag('guard', token);
    const action = body.action;
    return db.begin(async (tx) => {
      await tx`select set_config('sc.ticket',${session},true)`;
      if (action === 'logout') {
        await tx`delete from statement_preview.sessions where ticket=${session}`;
        return { signedIn: false };
      }
      const [s] =
        await tx`select address from statement_preview.sessions where ticket=${session} and expires>now()`;
      requireValue(s, expired, 401);
      if (action !== 'status')
        requireValue(same(guard, body.guard), 'The signed-in account changed. Please refresh.', 409);
      await tx`select set_config('sc.address',${s.address},true)`;
      const [member] =
        await tx`select id,plus from statement_preview.members where address=${s.address} for update`;
      requireValue(member, expired, 401);
      const id = member.id;
      await tx`select set_config('sc.owner',${id},true)`;
      if (action === 'enable') {
        requireValue(allowPlus && body.consent === true, 'Plus preview access is unavailable.', 403);
        await tx`update statement_preview.members set plus=true where id=${id}`;
        member.plus = true;
      }
      const result = { signedIn: true, guard, plus: member.plus, canEnable: allowPlus };
      if (!member.plus) {
        requireValue(['status', 'check'].includes(action), 'Plus is required to save history.', 403);
        const [quota] = await tx`select used from statement_preview.limits where owner_id=${id}
     and period=date_trunc('month',now() at time zone 'Europe/London')::date`;
        const used = quota?.used ?? [];
        if (action === 'check') {
          requireValue(validToken(body.fingerprint));
          const fingerprint = tag('checked', id, body.fingerprint);
          if (!used.includes(fingerprint)) {
            requireValue(
              used.length < 3,
              'All three checks used. Reopen a checked PDF or try again next month.',
              429,
            );
            used.push(fingerprint);
            await tx`insert into statement_preview.limits(owner_id,period,used)
        values(${id}, date_trunc('month',now() at time zone 'Europe/London')::date, ${tx.array(used)}::text[])
        on conflict(owner_id) do update set period=excluded.period,used=excluded.used`;
          }
        }
        return { ...result, left: 3 - used.length };
      }
      requireValue(['status', 'resume', 'enable', 'add', 'edit', 'remove'].includes(action));
      const [vault] = await tx`select version,sealed from statement_preview.vault where owner_id=${id}`;
      let version = vault?.version ?? 0,
        cards = vault ? open(id, version, vault.sealed) : [];
      if (['add', 'edit', 'remove'].includes(action)) {
        requireValue(
          body.version === version,
          'Your history changed in another tab. Refresh before saving.',
          409,
        );
        try {
          cards = historyChange(cards, body);
        } catch (e) {
          throw new AccountError(
            400,
            /^(The closing|[A-Z][a-z]{2} 20|Choose |Check |This card|Invalid )/.test(e.message)
              ? e.message
              : 'Check the statement figures.',
          );
        }
        version++;
        const sealed = seal(id, version, cards);
        requireValue(sealed.length <= 1048576, 'The preview history is full. Remove an older month first.');
        await tx`insert into statement_preview.vault(owner_id,version,sealed) values(${id},${version},${sealed})
        on conflict(owner_id) do update set version=excluded.version,sealed=excluded.sealed`;
      }
      return { ...result, version, cards };
    });
  }
  return { start, verify, run };
}

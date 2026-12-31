import {
  createHmac,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';

export const ticket = () => randomBytes(32).toString('hex');
export const code = () => String(randomInt(100000000)).padStart(8, '0');
export function same(a, b) {
  return (
    typeof a === 'string' &&
    typeof b === 'string' &&
    /^[a-f0-9]{64}$/.test(a) &&
    /^[a-f0-9]{64}$/.test(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
export function normalise(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 &&
    /^[a-z0-9_+'%-]+(?:\.[a-z0-9_+'%-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) &&
    email.indexOf('@') <= 64
    ? email
    : null;
}
export function secrets(identityKey, vaultKey) {
  if (!same(identityKey, identityKey) || !same(vaultKey, vaultKey) || same(identityKey, vaultKey))
    throw Error('Missing keys');
  function tag(...values) {
    return createHmac('sha256', Buffer.from(identityKey, 'hex')).update(JSON.stringify(values)).digest('hex');
  }
  const aad = (id, version) => Buffer.from(JSON.stringify(['statement-preview-v1', id, version]));
  const key = Buffer.from(vaultKey, 'hex');
  return {
    tag,
    seal(id, version, content) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(aad(id, version));
      const result = Buffer.concat([cipher.update(JSON.stringify(content), 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), result]).toString('base64');
    },
    open(id, version, text) {
      const raw = Buffer.from(text, 'base64');
      const cipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      cipher.setAAD(aad(id, version));
      cipher.setAuthTag(raw.subarray(12, 28));
      return JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString('utf8'));
    },
  };
}

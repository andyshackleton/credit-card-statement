import { test } from 'node:test';
import assert from 'node:assert/strict';

test('temporary sender is explicitly selected and the mail request contains only the sign-in email', async (t) => {
  process.env.NEXT_PUBLIC_SC_PREVIEW_SENDER = 'hello@yotion.co.uk';
  process.env.VERCEL_ENV = 'preview';
  const { send } = await import('../server/provider.mjs');
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent = JSON.parse(options.body);
    return { ok: true };
  });
  await send('reader@example.org', '00990099');
  assert.equal(sent.from, 'Statement Check <hello@yotion.co.uk>');
  assert.deepEqual(sent.to, ['reader@example.org']);
  assert.match(sent.text, /00990099/);
  assert.match(sent.html, /Yotion/);
  assert.doesNotMatch(sent.subject, /00990099/);
  assert.deepEqual(Object.keys(sent).sort(), ['from', 'html', 'subject', 'text', 'to']);
  assert.doesNotMatch(sent.html, /href=|verify#|<a /);
  assert.match(sent.html, /00990099/);
  for (const invalid of [{ flow: 'a'.repeat(64), link: 'b'.repeat(64) }, '1234567', '123456789', 12345678]) {
    await assert.rejects(send('reader@example.org', invalid, true), /Invalid code/);
  }
  await send('reader@example.org', '01234567', true);
  assert.match(sent.subject, /upload code/);
  assert.match(sent.text, /01234567/);
  assert.doesNotMatch(sent.html, /href=/);
  process.env.VERCEL_ENV = 'production';
  await assert.rejects(send('reader@example.org', '00990099'));
});

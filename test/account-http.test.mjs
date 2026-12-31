import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateway } from '../server/gateway.mjs';
import { ticket } from '../server/security.mjs';

const url = 'https://ppmavvhxrwpjbrzbmzlb.supabase.co',
  publishable = 'sb_publishable_test',
  key = ticket();
test('server calls only the pinned HTTPS operation, with separate application authorisation', async () => {
  const seen = [];
  const { ready } = gateway({
    url,
    publishable,
    key,
    transport: async (dest, opts) => {
      assert.equal(dest, url + '/rest/v1/rpc/statement_check_preview_v1');
      assert.deepEqual(JSON.parse(opts.body), { payload: { op: 'ready' } });
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.cache, 'no-store');
      assert.equal(opts.headers.apikey, publishable);
      seen.push(opts.headers['x-sc-gateway']);
      return opts.headers['x-sc-gateway'] === key
        ? Response.json({ ok: true })
        : new Response(null, { status: 403 });
    },
  });
  assert.equal(await ready(), true);
  assert.deepEqual(seen, [key, undefined]);
  assert.throws(() => gateway({ url: 'https://example.org', publishable, key }));
  assert.throws(() => gateway({ url, publishable: 'sb_secret_test', key }));
  await assert.rejects(
    gateway({ url, publishable, key, transport: async () => Response.json({ ok: true }) }).ready(),
  );
});

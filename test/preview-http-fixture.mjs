// Test only. Model PostgREST's transaction, role and headers using disposable local PostgreSQL.
import http from 'node:http';
import postgres from 'postgres';

export async function fixture() {
  const url = process.env.SC_TEST_URL;
  if (new URL(url).hostname !== '127.0.0.1') throw Error('Disposable local database required');
  const db = postgres(url, { max: 6, prepare: false });
  const server = http.createServer(async (req, res) => {
    try {
      if (
        req.method !== 'POST' ||
        req.url !== '/rest/v1/rpc/statement_check_preview_v1' ||
        req.headers.apikey !== process.env.SC_PUBLISHABLE_KEY
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      let body = '';
      for await (const chunk of req) body += chunk;
      const { payload } = JSON.parse(body);
      const result = await db.begin(async (tx) => {
        await tx`set local role anon`;
        await tx`select set_config('request.headers',${JSON.stringify(req.headers)},true),set_config('request.jwt.claims','{"role":"anon"}',true)`;
        const [row] = await tx`select public.statement_check_preview_v1(${tx.json(payload)}) as output`;
        return row.output;
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (e) {
      res.writeHead(e.code === '42501' ? 403 : 500);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    stop: async () => {
      server.close();
      await db.end();
    },
  };
}

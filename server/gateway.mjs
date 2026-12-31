// Server only. Never forward the browser's headers, cookies or requested URL.
export function gateway({ url, publishable, key, local = false, transport = fetch }) {
  if (!url || !publishable?.startsWith('sb_publishable_') || !key?.match(/^[a-f0-9]{64}$/))
    throw Error('Missing preview configuration');
  const origin = new URL(url);
  if (
    !(local && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin.origin)) &&
    (origin.origin !== 'https://ppmavvhxrwpjbrzbmzlb.supabase.co' || origin.username || origin.password)
  )
    throw Error('Unexpected preview host');
  const endpoint = origin.origin + '/rest/v1/rpc/statement_check_preview_v1';
  async function rpc(payload, credential = key) {
    const res = await transport(endpoint, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8500),
      headers: {
        'Content-Type': 'application/json',
        apikey: publishable,
        ...(credential ? { 'x-sc-gateway': credential } : {}),
      },
      body: JSON.stringify({ payload }),
    });
    if (!res.ok) {
      const err = Error('Account service unavailable');
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Unexpected account response');
    return data;
  }
  async function ready() {
    const data = await rpc({ op: 'ready' });
    if (data.ok !== true) throw Error('Account service is not ready');
    try {
      await rpc({ op: 'ready' }, null);
    } catch (e) {
      if (e.status === 401 || e.status === 403) return true;
      throw e;
    }
    throw Error('Access check failed');
  }
  return { rpc, ready };
}

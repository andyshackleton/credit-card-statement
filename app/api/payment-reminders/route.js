import { backend } from '../../../server/provider.mjs';
import { same } from '../../../server/security.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request) {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ') || !same(header.slice(7), process.env.CRON_SECRET))
    return new Response(null, { status: 401 });
  try {
    const { runReminders } = backend();
    const result = await runReminders();
    return Response.json(result, {
      status: result.failed ? 503 : 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

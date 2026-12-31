import postgres from 'postgres';
import { senderAddress, previewSender } from '../app/sender.mjs';
import { accounts } from './account.mjs';
import { secrets } from './security.mjs';

export async function send(email, pin) {
  if (
    process.env.VERCEL_ENV === 'production' ||
    (previewSender && process.env.VERCEL && process.env.VERCEL_ENV !== 'preview')
  )
    throw Error('Preview only');
  const from = 'Statement Check <' + senderAddress + '>';
  const note = previewSender ? 'Statement Check is using Yotion for email delivery during this preview.' : '';
  const subject = 'Your Statement Check sign-in code';
  const message =
    'Enter this code in the tab where you requested it within 10 minutes. Never share this code. If you didn’t request it, ignore this email.';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(9000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.RESEND_API_KEY },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      text: subject + ' is ' + pin + '. ' + message + (note ? ' ' + note : ''),
      html:
        '<div style="max-width:480px;margin:32px auto;padding:24px;font-family:Arial;color:#29223e"><strong>Statement <span style="color:#753b93">Check</span></strong><h1 style="font-size:25px">Your sign-in code</h1><p style="background:#f6f0fa;padding:20px;border-radius:16px;font-size:32px;letter-spacing:5px">' +
        pin +
        '</p><p style="line-height:1.6">' +
        message +
        '</p>' +
        (note ? '<p style="font-size:13px;color:#665d73">' + note + '</p>' : '') +
        '</div>',
    }),
  });
  if (!response.ok) throw Error('Mail delivery failed');
}
let db;
export function backend() {
  const url = process.env.SC_DATABASE_URL;
  if (!url || process.env.VERCEL_ENV === 'production') throw Error('Preview unavailable');
  const connection = new URL(url);
  const local = !process.env.VERCEL && connection.hostname === '127.0.0.1';
  const pooler = process.env.SC_POOLER_HOST?.trim();
  if (pooler && !local) {
    const project = connection.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
    if (!project || !/^aws-\d+-eu-west-2\.pooler\.supabase\.com$/.test(pooler))
      throw Error('Check the shared pooler settings.');
    connection.hostname = pooler;
    connection.port = '6543';
    connection.username += '.' + project;
  }
  db ??= postgres(connection.toString(), {
    ssl: local ? false : { rejectUnauthorized: true },
    max: 2,
    prepare: false,
    connect_timeout: 6,
    idle_timeout: 12,
    onnotice: () => {},
  });
  return {
    db,
    service: accounts({
      db,
      keys: secrets(process.env.SC_ID_KEY, process.env.SC_VAULT_KEY),
      send,
      allowPlus: process.env.SC_PLUS_PREVIEW === '1' && (local || process.env.VERCEL_ENV === 'preview'),
    }),
  };
}

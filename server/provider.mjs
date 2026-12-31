import { gateway } from './gateway.mjs';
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
export function backend() {
  const local = !process.env.VERCEL && process.env.SC_SUPABASE_URL?.startsWith('http://127.0.0.1:');
  if (
    !local &&
    (process.env.VERCEL_ENV !== 'preview' ||
      process.env.VERCEL_GIT_COMMIT_REF !== 'preview/statement-check-02a')
  )
    throw Error('Preview unavailable');
  const { rpc, ready } = gateway({
    url: process.env.SC_SUPABASE_URL,
    publishable: process.env.SC_PUBLISHABLE_KEY,
    key: process.env.SC_GATEWAY_KEY,
    local,
  });
  return {
    ready,
    service: accounts({
      rpc,
      keys: secrets(process.env.SC_ID_KEY, process.env.SC_VAULT_KEY),
      send,
      allowPlus: process.env.SC_PLUS_PREVIEW === '1',
    }),
  };
}

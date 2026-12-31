import { processPayments, enableSchedule } from './payment-mail.mjs';
import { gateway } from './gateway.mjs';
import { senderAddress, previewSender } from '../app/sender.mjs';
import { accounts } from './account.mjs';
import { secrets } from './security.mjs';

const branchHost = 'credit-card-statement-git-prev-200c81-andy-shackletons-projects.vercel.app';
export async function send(email, proof, upload = false, origin) {
  if (
    process.env.VERCEL_ENV === 'production' ||
    (previewSender && process.env.VERCEL && process.env.VERCEL_ENV !== 'preview')
  )
    throw Error('Preview only');
  const from = 'Statement Check <' + senderAddress + '>';
  const note = previewSender ? 'Statement Check is using Yotion for email delivery during this preview.' : '';
  const first = typeof proof !== 'string';
  let link;
  if (first) {
    if (!/^[0-9a-f]{64}$/.test(proof.flow) || !/^[0-9a-f]{64}$/.test(proof.link)) throw Error('Invalid link');
    const allowed = [branchHost, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
      .filter(Boolean)
      .map((host) => 'https://' + host);
    const local = !process.env.VERCEL && /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(origin);
    if (!local && !allowed.includes(origin)) throw Error('Untrusted verification host');
    link = origin + '/verify#' + proof.flow + '.' + proof.link;
  } else if (!/^\d{8}$/.test(proof)) throw Error('Invalid code');
  const subject = first
    ? 'Verify your Statement Check email'
    : upload
      ? 'Your Statement Check upload code'
      : 'Your Statement Check sign-in code';
  const message = first
    ? 'Open this link in the browser where you requested it. Keep the original tab open.'
    : 'Enter this code in the tab where you requested it.';
  const instructions =
    message + ' It expires in 10 minutes. Never share it. If you didn’t request it, ignore this email.';
  const action = first
    ? '<a href="' +
      link +
      '" style="display:inline-block;background:#743692;color:white;border-radius:12px;padding:14px 22px;text-decoration:none">Verify my email</a>'
    : '<p style="background:#f6f0fa;padding:20px;border-radius:16px;font-size:32px;letter-spacing:5px">' +
      proof +
      '</p>';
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
      text: subject + '\n\n' + (first ? link : proof) + '\n\n' + instructions + (note ? ' ' + note : ''),
      html:
        '<div style="max-width:480px;margin:32px auto;padding:24px;font-family:Arial;color:#29223e"><strong>Statement <span style="color:#753b93">Check</span></strong><h1 style="font-size:25px">' +
        subject +
        '</h1>' +
        action +
        '<p style="line-height:1.6">' +
        instructions +
        '</p>' +
        (note ? '<p style="font-size:13px;color:#665d73">' + note + '</p>' : '') +
        '</div>',
    }),
  });
  if (!response.ok) throw Error('Mail delivery failed');
}
export function backend(origin, oidcToken) {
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
  const keys = secrets(process.env.SC_ID_KEY, process.env.SC_VAULT_KEY);
  const mailEnabled = !!process.env.RESEND_API_KEY && (local || !!process.env.CRON_SECRET);
  return {
    ready,
    runReminders: async () => {
      if (!mailEnabled) throw Error('Mail disabled');
      return processPayments({ rpc, keys });
    },
    service: accounts({
      rpc,
      keys,
      prepareMail: async () => {
        if (!mailEnabled) throw Error('Mail disabled');
        if (!local) await enableSchedule(oidcToken);
      },
      send: (email, proof, upload) => send(email, proof, upload, origin),
      allowPlus: process.env.SC_PLUS_PREVIEW === '1',
    }),
  };
}

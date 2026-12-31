'use client';
import { useEffect, useRef, useState } from 'react';
import '../arc/foundation.css';
import '../style.css';
import '../member.css';
import { Button } from '../arc/button/button';

export default function VerificationLink() {
  const link = useRef('');
  const [state, setState] = useState('waiting');
  const [copy, setCopy] = useState(false);
  useEffect(() => {
    if (!link.current) link.current = window.location.hash.slice(1);
    window.history.replaceState(null, '', window.location.pathname);
    if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(link.current)) {
      setState('invalid');
      return;
    }
    const [flow, secret] = link.current.split('.');
    if (!window.BroadcastChannel) {
      setState('other');
      return;
    }
    // The new tab never signs in. Only the requesting tab has the address,
    // browser challenge and selected PDF. No proof goes into URL query logs.
    const channel = new BroadcastChannel('statement-check-' + flow);
    const timer = setTimeout(() => setState('other'), 4500);
    channel.onmessage = (event) => {
      if (!['confirmed', 'invalid'].includes(event.data)) return;
      clearTimeout(timer);
      setState(event.data);
      channel.close();
    };
    channel.postMessage({ secret });
    return () => {
      clearTimeout(timer);
      channel.close();
    };
  }, []);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + '/verify#' + link.current);
      setCopy(true);
    } catch {
      setState('manual');
    }
  }
  const messages = {
    waiting: ['Checking your email…', 'Keep the original Statement Check tab open.'],
    confirmed: ['Email verified', 'Return to your original tab to continue. You can close this one.'],
    invalid: ['This link is no longer valid', 'Return to Statement Check and request a new email.'],
    other: [
      'Return to your original tab',
      'If your email opened in another browser, copy the link and paste it into the Statement Check tab where you requested it.',
    ],
    manual: ['Copy the link from your email', 'Paste it in the original Statement Check tab.'],
  };
  return (
    <main className="wrap authPreview verificationPage">
      <img src="/statement-check-02a.svg" alt="Statement Check" width="220" />
      <div aria-live="polite">
        <h1>{messages[state][0]}</h1>
        <p>{messages[state][1]}</p>
      </div>
      {state === 'other' && (
        <Button className="cta compact" onClick={copyLink}>
          {copy ? 'Link copied' : 'Copy verification link'}
        </Button>
      )}
      <p className="smallPrint">If you didn’t request this email, close this tab. Never share your link.</p>
    </main>
  );
}

import { useState, useRef, useEffect } from 'react';
import { previewSender, senderAddress } from './sender.mjs';
import { LockKeyhole, Mail, Plus, ArrowRight, WalletCards } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { monthLabel } from './history.mjs';
import { gbp } from './plan';

export async function request(action, fields = {}) {
  let response, data;
  try {
    response = await fetch('/api/account', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    });
    data = await response.json();
  } catch {
    throw new Error('Couldn’t reach Statement Check. Check your connection and try again.');
  }
  if (!response.ok || typeof data !== 'object') {
    const err = new Error(data?.error || 'The service is temporarily unavailable.');
    err.status = response.status;
    throw err;
  }
  return data;
}
export function nextCard(cards) {
  for (let i = 1; i <= 20; i++) if (!cards.some((c) => c.id === i)) return i;
  return null;
}

export function Verify({ hasFile, plusEntry, done, busy, setBusy, initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail),
    [sent, setSent] = useState(false),
    [pin, setPin] = useState(''),
    [error, fail] = useState(''),
    [retryAfter, setRetryAfter] = useState(0);
  const sending = useRef(false),
    verifying = useRef(false),
    field = useRef(null);
  async function start() {
    if (sending.current || verifying.current) return;
    sending.current = true;
    setBusy('Sending…');
    fail('');
    try {
      await request('start', { email, upload: hasFile });
      setPin('');
      setSent(true);
      setRetryAfter(Date.now() + 60000);
      requestAnimationFrame(() => field.current?.focus());
    } catch (e) {
      fail(e.message);
    } finally {
      sending.current = false;
      setBusy('');
    }
  }
  useEffect(() => {
    if (initialEmail && hasFile) start();
  }, []);
  useEffect(() => {
    if (!retryAfter) return;
    const timer = setTimeout(() => setRetryAfter(0), Math.max(0, retryAfter - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAfter]);
  async function complete(value) {
    if (verifying.current || sending.current || !/^\d{8}$/.test(value)) return;
    verifying.current = true;
    const started = Date.now();
    setBusy('Checking…');
    fail('');
    try {
      const current = await request('verify', { email, code: value, upload: hasFile });
      setBusy('');
      done(current, email, started);
    } catch (e) {
      fail(e.message);
      setPin('');
      verifying.current = false;
      setBusy('');
      requestAnimationFrame(() => field.current?.focus());
    }
  }
  function enterCode(event) {
    if (verifying.current || sending.current) return;
    const digits = event.target.value.replace(/[\s-]/g, '');
    if (!/^\d{0,8}$/.test(digits)) {
      fail('Enter just the 8 digits from the email.');
      return;
    }
    fail('');
    setPin(digits);
    if (digits.length === 8) complete(digits);
  }
  function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!sent) return start();
    complete(pin);
  }
  return (
    <form className="verifyForm" method="post" onSubmit={submit}>
      <div className="eyebrow">
        <Mail size={18} />
        {plusEntry ? 'Statement Check Plus' : 'Free & Plus'}
      </div>
      <h2 id="title">
        {sent
          ? 'Enter your code'
          : plusEntry
            ? 'Get started with Plus'
            : hasFile
              ? 'Check your statement'
              : 'Sign in with email'}
      </h2>
      {hasFile && !sent && (
        <div className="readyFile">
          <LockKeyhole size={16} />
          Your PDF stays on this device
        </div>
      )}
      {sent ? (
        <>
          <p>
            We sent a code to <strong>{email}</strong>. It expires in 10 minutes.
          </p>
          <Input
            key="code"
            ref={field}
            type="text"
            name="code"
            label="8-digit code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{8}"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={pin}
            readOnly={!!busy}
            onChange={enterCode}
            autoFocus
          />
          <p className="smallPrint" role="status">
            {busy || 'We’ll continue automatically.'}
          </p>
        </>
      ) : (
        <>
          {plusEntry ? (
            <p>
              New to Plus? All you need is your email. We’ll send an 8-digit code to get you started or sign
              you back in.
            </p>
          ) : (
            <p>We’ll email you an 8-digit code to {hasFile ? 'open your statement' : 'sign in'}.</p>
          )}
          <Input
            key="email"
            type="email"
            label="Email address"
            autoComplete="email"
            required
            value={email}
            readOnly={!!busy}
            maxLength={254}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {sent ? (
        <>
          <div className="verifyActions">
            <button
              type="button"
              className="link"
              disabled={!!busy}
              onClick={() => {
                setSent(false);
                setPin('');
                fail('');
              }}
            >
              Change email
            </button>
            <button type="button" className="link" disabled={!!busy || !!retryAfter} onClick={start}>
              {retryAfter ? 'Resend in 1 min' : 'Resend code'}
            </button>
          </div>
          {previewSender && <p className="smallPrint senderNote">Sent by {senderAddress}</p>}
        </>
      ) : (
        <>
          <Button type="submit" className="cta compact" disabled={!!busy}>
            {busy || 'Email me a code'} <ArrowRight size={17} />
          </Button>
          {plusEntry && <p className="smallPrint">Free during the preview. No payment details needed.</p>}
          {hasFile && (
            <p className="smallPrint">
              Free includes three different statements a month. Each upload needs a new code.
            </p>
          )}
        </>
      )}
    </form>
  );
}

export function Consent({ enable, decline, busy, error, withReport, trialSetup }) {
  return (
    <>
      <div className="eyebrow">
        <WalletCards size={18} />
        Plus preview · £0
      </div>
      <h2 id="title">
        {trialSetup ? 'Set up your private trial' : withReport ? 'Save my progress with Plus' : 'Set up Plus'}
      </h2>
      {trialSetup && (
        <p>
          Start Plus to compare repayment methods in My Plan. You’ve already signed in, so you can add
          statements without another code during this visit.
        </p>
      )}
      <p>
        {withReport
          ? 'Save this statement and track your cards month by month.'
          : 'Add statements from several cards at once and track your progress month by month.'}{' '}
        No subscription or payment will start.
      </p>
      <p>
        We’ll save {withReport ? 'this statement’s figures and ' : ''}your future statement figures and plans
        in your account. Your PDFs, card numbers and transactions stay on this device.
      </p>
      <details className="plusStorage">
        <summary>What gets saved?</summary>
        <p>
          We save monthly figures such as balances, dates, minimum payments, credit limits and rates, plus any
          nicknames, payment scenarios and target month you set.
        </p>
        <p>
          Our server encrypts your history for storage and decrypts it when you sign in. You can remove cards
          in My account.
        </p>
      </details>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Button className="cta compact" disabled={!!busy} onClick={enable}>
        {busy || (withReport ? 'Enable Plus and save figures' : 'Start using Plus')}
      </Button>
      <button className="link stayFree" type="button" onClick={decline} disabled={!!busy}>
        Stay on Free
      </button>
    </>
  );
}

export function ChooseCard({ cards, select }) {
  const unused = nextCard(cards);
  return (
    <>
      <div className="eyebrow">
        <LockKeyhole size={17} />
        Plus · Automatic saving
      </div>
      <h2 id="title">Which card is this?</h2>
      <p>Choose where to save the monthly figures. We don’t use your card number to match statements.</p>
      <div className="pickSaved">
        {cards.map((c) => (
          <button key={c.id} onClick={() => select(c.id)}>
            <WalletCards size={18} />
            {c.name || 'Card ' + c.id}{' '}
            <span>
              {monthLabel(c.rows.at(-1).month)} · {gbp(c.rows.at(-1).balance / 100)}
            </span>
          </button>
        ))}
        {unused && (
          <button onClick={() => select(unused)}>
            <Plus size={18} />
            New card
          </button>
        )}
      </div>
    </>
  );
}

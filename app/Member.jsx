import { useState, useRef, useEffect } from 'react';
import { previewSender, senderAddress } from './sender.mjs';
import { LockKeyhole, Mail, Plus, LogOut, ArrowRight, Check, WalletCards, Trash2 } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { PaymentAlerts } from './PaymentAlerts';
import { BalanceChart } from './HistoryPanel';
import { monthLabel } from './history.mjs';
import { totals } from './records.mjs';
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

export function Verify({ hasFile, done, busy, setBusy, initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail),
    [flow, setFlow] = useState(''),
    [pin, setPin] = useState(''),
    [error, fail] = useState(''),
    [manual, paste] = useState(false);
  const sending = useRef(false),
    verifying = useRef(false);
  const sent = !!flow;
  async function start() {
    if (sending.current) return;
    sending.current = true;
    setBusy('Sending…');
    fail('');
    try {
      const result = await request('start', { email, upload: hasFile });
      setFlow(result.flow);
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
  async function complete(value, channel) {
    if (verifying.current) return;
    verifying.current = true;
    setBusy('Checking…');
    fail('');
    try {
      const current = await request('verify', { email, code: value, upload: hasFile });
      channel?.postMessage('confirmed');
      setBusy('');
      done(current, email);
    } catch (e) {
      channel?.postMessage('invalid');
      fail(e.message);
      verifying.current = false;
      setBusy('');
    }
  }
  useEffect(() => {
    if (!flow || !window.BroadcastChannel) return;
    const channel = new BroadcastChannel('statement-check-' + flow);
    channel.onmessage = (event) => {
      const secret = event.data?.secret;
      if (typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret)) complete(secret, channel);
    };
    return () => channel.close();
  }, [flow]);
  function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!sent) return start();
    if (manual) {
      const prefix = location.origin + '/verify#' + flow + '.';
      if (!pin.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(pin.slice(prefix.length))) {
        fail('Paste the latest verification link from your email.');
        return;
      }
      return complete(pin.slice(prefix.length));
    }
    return complete(pin);
  }
  return (
    <form className="verifyForm" method="post" onSubmit={submit}>
      <div className="eyebrow">
        <Mail size={18} />
        Free &amp; Plus
      </div>
      <h2 id="title">
        {sent ? 'Check your email' : hasFile ? 'Check your statement' : 'Sign in with email'}
      </h2>
      {hasFile && (
        <div className="readyFile">
          <LockKeyhole size={16} />
          PDF selected · Still on this device
        </div>
      )}
      <p>
        {sent
          ? (initialEmail && initialEmail === email
              ? 'Enter the new 8-digit code sent to ' + email + '.'
              : 'We’ve emailed ' +
                email +
                '. Open the verification link in this browser, or enter the 8-digit code if you’ve verified before.') +
            ' It expires in 10 minutes.'
          : 'New here? We’ll send a verification link. If you’ve verified before, we’ll send an 8-digit code.'}
      </p>
      {previewSender && (
        <p className="smallPrint senderNote">
          Preview emails come from <strong>{senderAddress}</strong>.
        </p>
      )}
      {sent ? (
        manual ? (
          <Input
            key="link"
            label="Verification link"
            autoComplete="off"
            required
            value={pin}
            onChange={(e) => setPin(e.target.value.trim())}
            autoFocus
          />
        ) : (
          <Input
            key="pin"
            label="Sign-in code"
            autoComplete="one-time-code"
            inputMode="numeric"
            required
            pattern="[0-9]{8}"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            autoFocus
          />
        )
      ) : (
        <Input
          key="email"
          type="email"
          label="Email address"
          autoComplete="email"
          required
          value={email}
          maxLength={254}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus
        />
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="cta compact" disabled={!!busy}>
        {busy ||
          (sent ? (manual ? 'Verify link' : hasFile ? 'Check statement' : 'Sign in') : 'Continue with email')}
        <ArrowRight size={17} />
      </Button>
      {sent ? (
        <div className="verifyActions">
          {(!initialEmail || initialEmail !== email) && (
            <button
              type="button"
              className="link"
              disabled={!!busy}
              onClick={() => {
                paste(!manual);
                setPin('');
                fail('');
              }}
            >
              {manual ? 'Enter a code' : 'Link opened elsewhere? Paste it here'}
            </button>
          )}
          <button
            type="button"
            className="link"
            disabled={!!busy}
            onClick={() => {
              setFlow('');
              setPin('');
              paste(false);
              fail('');
            }}
          >
            Change email or request a new email
          </button>
        </div>
      ) : (
        <p className="smallPrint">
          Free includes three different statements each month. Each new upload needs email confirmation, even
          if you’ve checked that PDF before.
        </p>
      )}
    </form>
  );
}

export function Consent({ enable, busy, error, withReport }) {
  return (
    <>
      <div className="eyebrow">
        <WalletCards size={18} />
        Plus preview · £0
      </div>
      <h2 id="title">Remember my progress</h2>
      <p>
        See your cards together and pick up where you left off next month. No subscription or payment will
        start.
      </p>
      <p>
        When you enable Plus, we automatically save {withReport ? 'this report’s monthly figures and ' : ''}
        figures from future checks, including payment due dates, credit limits and purchase rates, and any
        payment amount you save. Your PDF, card numbers and transactions stay on this device.
      </p>
      <p>
        Our server encrypts your history before storing it and decrypts it when you sign in. You can remove
        cards in My account.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Button className="cta compact" disabled={!!busy} onClick={enable}>
        {busy || 'Enable Plus and save figures'}
      </Button>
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
            Card {c.id}{' '}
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

export function Member({ saveReminder, profile, choose, logout, remove, busy, error, back }) {
  const [selected, pick] = useState(0),
    [deleting, confirm] = useState(false);
  const summary = useRef(null);
  function selectCard(id) {
    pick(id);
    confirm(false);
    if (window.matchMedia('(max-width: 990px)').matches) {
      requestAnimationFrame(() => {
        const panel = summary.current;
        if (panel) (panel.querySelector('.cardFacts') ?? panel).scrollIntoView({ block: 'center' });
      });
    }
  }
  const cards = profile.cards || [];
  const card = cards.find((c) => c.id === selected);
  const rows = card ? card.rows : cards.length === 1 ? cards[0].rows : totals(cards);
  const last = rows.at(-1);
  const newest = Math.max(...cards.map((c) => c.rows.at(-1).month));
  return (
    <main id="main" className="wrap workspace memberSpace" tabIndex={-1}>
      <div className="eyebrow">
        <Check size={17} />
        Verified · Plus preview
      </div>
      <div className="welcome">
        <div>
          <h1>My Progress</h1>
          <p>Your monthly figures are saved automatically.</p>
        </div>
        <Button className="cta compact" disabled={!!busy} onClick={() => choose(card?.id)}>
          <Plus size={17} />
          {card ? 'Add a month' : 'Choose a PDF'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <PaymentAlerts cards={cards} save={saveReminder} disabled={!!busy} />
      {cards.length > 0 ? (
        <div className="accountGrid">
          <section className="pane" ref={summary}>
            <h2>{card ? 'Card ' + card.id : 'All cards'}</h2>
            {!card && newest !== last?.month && (
              <p>Combined figures include only months with a statement for every card.</p>
            )}
            {last ? (
              <>
                <p className="period">{monthLabel(last.month)} · Closing balance</p>
                <strong className="memberAmount">{gbp(last.balance / 100, true)}</strong>
                <BalanceChart
                  key={selected + '-' + profile.version}
                  rows={rows}
                  cardDetails
                  combined={!card && cards.length > 1}
                />
              </>
            ) : (
              <p>No complete months yet. Choose a card to see its figures.</p>
            )}
            {card && (
              <>
                <p>
                  My Plan ·{' '}
                  {card.payment != null ? gbp(card.payment / 100) + ' per month saved' : 'No payment saved'}
                </p>
                {deleting ? (
                  <div className="removeHistory">
                    <p>Delete all saved figures and the payment scenario for Card {card.id}?</p>
                    <button
                      className="link"
                      disabled={!!busy}
                      onClick={async () => {
                        if (await remove(card.id)) {
                          pick(0);
                          confirm(false);
                        }
                      }}
                    >
                      Delete this history
                    </button>
                    <button className="link" onClick={() => confirm(false)}>
                      Keep card
                    </button>
                  </div>
                ) : (
                  <button className="link" onClick={() => confirm(true)}>
                    <Trash2 size={15} />
                    Remove card
                  </button>
                )}
              </>
            )}
          </section>
          <section className="pane">
            <div className="spread">
              <h2>Your cards</h2>
              <button className="link" onClick={() => selectCard(0)}>
                All cards
              </button>
            </div>
            {cards.map((c, i) => (
              <button
                className="cardLine"
                key={c.id}
                aria-pressed={card === c}
                onClick={() => selectCard(c.id)}
              >
                <span aria-hidden="true" className={'miniCard tone' + (i % 3)}>
                  <i />
                </span>
                <span>
                  Card {c.id}
                  <small>
                    {monthLabel(c.rows.at(-1).month)} · {c.rows.length} saved
                    {c.rows.at(-1).purchaseRate != null &&
                      ' · ' + c.rows.at(-1).purchaseRate / 10000 + '% purchases'}
                  </small>
                </span>
                <span>{gbp(c.rows.at(-1).balance / 100)}</span>
              </button>
            ))}
            {nextCard(cards) && (
              <button className="link" onClick={() => choose(nextCard(cards))}>
                <Plus size={16} />
                Add a card
              </button>
            )}
            <p className="smallPrint">
              Open a PDF for the full report and My Plan. Monthly figures, alert settings and saved payment
              amounts are kept here.
            </p>
          </section>
        </div>
      ) : (
        <section className="pane">
          <h2>Add your first card</h2>
          <p>Choose a statement to start your history. We’ll save just the monthly figures.</p>
        </section>
      )}
      <div className="demoFoot">
        <span>
          <LockKeyhole size={15} />
          Your PDFs stay on your device
        </span>
        <button onClick={back}>Home</button>
        <button onClick={logout} disabled={!!busy}>
          <LogOut size={15} />
          Sign out
        </button>
      </div>
    </main>
  );
}

import { useState } from 'react';
import { previewSender, senderAddress } from './sender.mjs';
import { LockKeyhole, Mail, Plus, LogOut, ArrowRight, Check, WalletCards, Trash2 } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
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

export function Verify({ hasFile, done, busy, setBusy }) {
  const [email, setEmail] = useState(''),
    [sent, setSent] = useState(false),
    [pin, setPin] = useState(''),
    [error, fail] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(sent ? 'Verifying…' : 'Sending…');
    fail('');
    try {
      if (!sent) {
        await request('start', { email });
        setSent(true);
      } else {
        const profile = await request('verify', { email, code: pin });
        setBusy('');
        done(profile);
        return;
      }
    } catch (e) {
      fail(e.message);
    }
    setBusy('');
  }
  return (
    <form className="verifyForm" method="post" onSubmit={submit}>
      <div className="eyebrow">
        <Mail size={18} />
        Free &amp; Plus
      </div>
      <h2 id="title">
        {sent ? 'Check your email' : hasFile ? 'Verify to see your report' : 'Sign in with email'}
      </h2>
      {hasFile && (
        <div className="readyFile">
          <LockKeyhole size={16} />
          PDF selected · Still on this device
        </div>
      )}
      <p>
        {sent
          ? 'Enter the 8-digit code sent to ' + email + '. It expires in 10 minutes.'
          : 'We’ll email you a one-time code. Enter it here to continue. No password or payment needed.'}
      </p>
      {previewSender && (
        <p className="smallPrint senderNote">
          During this preview, your code comes from <strong>{senderAddress}</strong>.
        </p>
      )}
      {sent ? (
        <Input
          key="pin"
          label="Verification code"
          autoComplete="one-time-code"
          inputMode="numeric"
          required
          pattern="[0-9]{8}"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
          autoFocus
        />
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
        {busy || (sent ? 'Verify and continue' : 'Email me a code')}
        <ArrowRight size={17} />
      </Button>
      {sent ? (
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
          Change email or request a new code
        </button>
      ) : (
        <p className="smallPrint">
          Check three different statements free each month. We recognise repeat checks so they don’t count
          twice. Only Plus saves monthly figures.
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
        figures from future checks and any payment amount you save. Your PDF, card numbers and transactions
        stay on this device.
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

export function Member({ profile, choose, upgrade, logout, remove, busy, error, back }) {
  const [selected, pick] = useState(0),
    [deleting, confirm] = useState(false);
  const cards = profile.cards || [];
  const card = cards.find((c) => c.id === selected);
  const rows = card ? card.rows : totals(cards);
  const last = rows.at(-1);
  const newest = Math.max(...cards.map((c) => c.rows.at(-1).month));
  return (
    <main id="main" className="wrap workspace memberSpace" tabIndex={-1}>
      <div className="eyebrow">
        <Check size={17} />
        Verified · {profile.plus ? 'Plus preview' : 'Free'}
      </div>
      <div className="welcome">
        <div>
          <h1>{profile.plus ? 'My Progress' : 'My account'}</h1>
          <p>
            {profile.plus
              ? 'Your monthly figures are saved automatically.'
              : 'You have ' + profile.left + ' of 3 checks left this month. Reopen the same PDF for free.'}
          </p>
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
      {profile.plus && cards.length > 0 ? (
        <div className="accountGrid">
          <section className="pane">
            <h2>{card ? 'Card ' + card.id : 'All cards'}</h2>
            {!card && newest !== last?.month && (
              <p>Combined figures include only months with a statement for every card.</p>
            )}
            {last ? (
              <>
                <p className="period">{monthLabel(last.month)} · Closing balance</p>
                <strong className="memberAmount">{gbp(last.balance / 100, true)}</strong>
                <BalanceChart key={selected + '-' + profile.version} rows={rows} />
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
              <button
                className="link"
                onClick={() => {
                  pick(0);
                  confirm(false);
                }}
              >
                All cards
              </button>
            </div>
            {cards.map((c, i) => (
              <button
                className="cardLine"
                key={c.id}
                aria-pressed={card === c}
                onClick={() => {
                  pick(c.id);
                  confirm(false);
                }}
              >
                <span aria-hidden="true" className={'miniCard tone' + (i % 3)}>
                  <i />
                </span>
                <span>
                  Card {c.id}
                  <small>
                    {monthLabel(c.rows.at(-1).month)} · {c.rows.length} saved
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
              Open a PDF for the full report and My Plan. Only monthly figures and your saved payment are kept
              here.
            </p>
          </section>
        </div>
      ) : (
        <section className="pane">
          <h2>{profile.plus ? 'Add your first card' : 'Check one statement at a time'}</h2>
          <p>
            {profile.plus
              ? 'Choose a statement to start your history. We’ll save just the monthly figures.'
              : 'Your reports stay on this device and clear when closed. You can use your checks on different cards.'}
          </p>
          {!profile.plus && profile.canEnable && (
            <button className="link" onClick={upgrade}>
              Try Plus free and keep monthly history <ArrowRight size={16} />
            </button>
          )}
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

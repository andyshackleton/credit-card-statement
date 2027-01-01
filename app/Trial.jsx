import { useState } from 'react';
import { request } from './Member';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { gbp } from './plan';
import { cardName, monthName } from './saved-plan.mjs';

export function Trial({ profile }) {
  const [ids, select] = useState([]);
  const [amount, setAmount] = useState('');
  const [result, show] = useState(null);
  const [busy, wait] = useState(false);
  const selected = profile.cards.filter((c) => ids.includes(c.id));
  const minimum = selected.reduce((sum, c) => sum + (c.rows.at(-1).minimum || 0), 0);
  async function calculate(e) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    show(null);
    try {
      show(await request('trial', { guard: profile.guard, version: profile.version, ids, amount }));
    } catch (error) {
      show({ error: error.message });
    } finally {
      wait(false);
    }
  }
  return (
    <details className="pane trial">
      <summary>Private trial · Compare repayment methods</summary>
      <p>
        For your own testing only. Results use your latest saved figures and won’t change My Plan or make
        payments.
      </p>
      <form onSubmit={calculate}>
        <fieldset disabled={busy}>
          <legend>Select at least two cards from the same month</legend>
          {profile.cards.map((c) => {
            const row = c.rows.at(-1);
            return (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(c.id)}
                  onChange={(e) => {
                    show(null);
                    select(e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id));
                  }}
                />
                {cardName(c)} · {monthName(row.month)} · {gbp(row.balance / 100)}
              </label>
            );
          })}
          <Input
            label="Total monthly budget (£)"
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              show(null);
              setAmount(e.target.value);
            }}
          />
          {ids.length >= 2 && selected.every((c) => c.rows.at(-1).minimum) && (
            <p>Combined statement minimums · {gbp(minimum / 100, true)}</p>
          )}
          <Button type="submit" className="cta compact" disabled={busy || ids.length < 2 || !amount}>
            {busy ? 'Calculating…' : 'Compare methods'}
          </Button>
        </fieldset>
      </form>
      {result?.error && <p role="alert">{result.error}</p>}
      <div className="accountGrid" aria-live="polite">
        {result?.outcomes?.map((outcome) => (
          <section key={outcome.method}>
            <h3>
              {outcome.method === 'snowball'
                ? 'Snowball · smallest balance first'
                : 'Avalanche · highest rate first'}
            </h3>
            {outcome.months ? (
              <>
                <p>
                  {outcome.months} months · {gbp(outcome.interest, true)} estimated interest
                </p>
                <dl className="statementLines">
                  {outcome.debts.map((d, i) => (
                    <div key={i}>
                      <dt>
                        {d.label}
                        <small>Clears in month {d.cleared}</small>
                      </dt>
                      <dd>
                        {gbp(d.firstPayment / 100, true)}
                        <small>First payment</small>
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p>Beyond the 50-year estimate.</p>
            )}
          </section>
        ))}
      </div>
      <p>
        Both models apply fixed statement minimums before allocating the rest of your budget. They assume
        fixed rates, monthly interest and no new spending or fees. Actual minimums can change.
      </p>
    </details>
  );
}

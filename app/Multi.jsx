import { nextCard } from './Member';
import { useRef, useState } from 'react';
import { comparisonCard, compareRepayments } from '../public/card-comparison.mjs';
import { example, secondExample } from './sample.mjs';
import { readPDF } from './reader';
import { statementDay } from '../public/payoff.mjs';
import { gbp } from './plan';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { Plus, Trash2, WalletCards } from 'lucide-react';

function check(report, i, sample) {
  const card = comparisonCard(report, i + 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = statementDay(report.metrics.due?.value),
    date = statementDay(report.metrics.statementDate?.value);
  if (!sample && ((due && due < today) || (date && today - date > 45 * 86400000)))
    card.reason = 'Choose a recent statement with a current payment date.';
  return card;
}
const duration = (n) => n + ' month' + (n === 1 ? '' : 's');
function Strategy({ name, outcome }) {
  return (
    <section className="strategy">
      <h3>{name}</h3>
      {outcome.months ? (
        <>
          <strong>{duration(outcome.months)}</strong>
          <p>{gbp(outcome.interest, true)} estimated interest</p>
          <div className="rows">
            {outcome.debts.map((d) => (
              <div key={d.label}>
                <span>
                  {d.label}
                  <small>Cleared in month {d.cleared}</small>
                </span>
                <b>
                  {gbp(d.firstPayment / 100, true)}
                  <small>First payment</small>
                </b>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>This scenario exceeds the 50-year estimate.</p>
      )}
    </section>
  );
}
export function Multi({ data, choose, single, saveCard, available, primaryCard }) {
  const sample = data === example;
  const [reports, setReports] = useState(() => (sample ? [example, secondExample] : [data]));
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [customBudget, setBudget] = useState(sample ? '375' : '');
  const [target, pick] = useState('');
  const [included, setIncluded] = useState([primaryCard]);
  const budget = customBudget;
  const input = useRef(null);
  const cards = reports.map((report, i) => check(report, i, sample));
  const minimum = cards.reduce((n, c) => n + Math.round((c.minimum?.value || 0) * 100), 0) / 100;
  const valid = cards.length > 1 && cards.every((c) => !c.reason);
  const ready =
    valid &&
    /^\d+(\.\d{1,2})?$/.test(budget) &&
    Number(budget) >= minimum &&
    Number.isSafeInteger(Math.round(Number(budget) * 100));
  const high = ready && compareRepayments(cards, Number(budget), 'avalanche');
  const low = ready && compareRepayments(cards, Number(budget), 'snowball');
  async function add(file) {
    if (!file || busy) return;
    setBusy('Reading PDF…');
    setError('');
    try {
      const d = await readPDF(file, setBusy, reports);
      if (!target) throw Error('Choose a card for these figures.');
      try {
        await saveCard(d, Number(target));
      } catch (e) {
        setError(e.message);
        return;
      }
      setIncluded([...included, Number(target)]);
      pick('');
      setReports([...reports, d]);
    } catch (e) {
      setError(
        /^(Choose|This file|No statement|We couldn)/.test(e.message)
          ? e.message
          : 'We couldn’t read that PDF. Choose a recent text-based statement.',
      );
    } finally {
      setBusy('');
    }
  }
  return (
    <section className="multi">
      <div className="eyebrow">
        <WalletCards />
        {sample ? 'Two sample cards' : 'Your cards'}
      </div>
      <h2>How do the two scenarios compare?</h2>
      <p>
        Compare paying extra towards the smallest balance or the highest rate. Both plans cover each card’s
        minimum first, using the same total monthly budget.
      </p>
      <div className="multiGrid">
        <div>
          <div className="rows">
            {cards.map((c, i) => (
              <div key={i}>
                <span>
                  {c.label}
                  <small>
                    {c.reason || c.rate.value + '% a year · ' + gbp(c.minimum.value) + ' minimum'}
                  </small>
                </span>
                <b>{gbp(c.balance?.value)}</b>
                {!sample && i > 0 && (
                  <button
                    disabled={!!busy}
                    onClick={() => {
                      setIncluded(included.filter((_, j) => i !== j));
                      setReports(reports.filter((_, j) => i !== j));
                      setError('');
                    }}
                    aria-label={'Remove ' + c.label}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {!sample && !cards[0].reason && (
            <>
              <label className="memberSelect">
                Save figures to
                <select value={target} disabled={!!busy} onChange={(e) => pick(e.target.value)}>
                  <option value="">Choose a card</option>
                  {available
                    .filter((c) => !included.includes(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Card {c.id}
                      </option>
                    ))}
                  {nextCard(available) && <option value={nextCard(available)}>New card</option>}
                </select>
              </label>
              <input
                hidden
                ref={input}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  const selected = e.target.files[0];
                  e.target.value = '';
                  add(selected);
                }}
              />
              <Button
                variant="secondary"
                className="alt compact"
                disabled={!!busy || !target}
                onClick={() => {
                  input.current.value = '';
                  input.current.click();
                }}
              >
                <Plus size={18} />
                Add another statement
              </Button>
              <p className="hint" role="status">
                {busy ||
                  'Each card needs a recent statement with one fixed rate. Removing a card here only changes this comparison.'}
              </p>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
          {!sample && cards[0].reason && (
            <Button variant="secondary" className="alt compact" onClick={choose}>
              Replace first statement
            </Button>
          )}
        </div>
        <div className="budget">
          {valid ? (
            <Input
              label="Total monthly budget (£)"
              inputMode="decimal"
              placeholder={'At least ' + gbp(minimum)}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              error={
                budget && !ready
                  ? 'Enter at least ' + gbp(minimum) + ' with up to two decimal places.'
                  : undefined
              }
            />
          ) : (
            <p>
              {cards.some((c) => c.reason)
                ? 'Replace or remove the flagged statements before comparing payments.'
                : 'Add a second eligible card to compare the two approaches.'}
            </p>
          )}
          <p role="status">{valid ? 'Combined minimum shown on the statements · ' + gbp(minimum) : ''}</p>
        </div>
      </div>
      {ready && (
        <div className="multiGrid">
          <Strategy name="Snowball · smallest balance first" outcome={low} />
          <Strategy name="Avalanche · highest rate first" outcome={high} />
        </div>
      )}
      {valid && ready && (
        <details className="reviewPlans">
          <summary>Repayment estimates at a glance</summary>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Cards</th>
                  <th>Monthly payment</th>
                  <th>Time</th>
                  <th>Interest</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [single, 'Adjusted payment'],
                  [low, 'Snowball'],
                  [high, 'Avalanche'],
                ].map(([plan, name], i) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>{i ? cards.length : 1}</td>
                    <td>{gbp(i ? Number(budget) : plan?.payment, true)}</td>
                    <td>{plan?.months ? duration(plan.months) : 'Unavailable'}</td>
                    <td>{gbp(plan?.interest, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <details className="reviewPlans">
        <summary>Check figures against each PDF</summary>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>Card</th>
                <th>Statement date</th>
                <th>Balance</th>
                <th>Minimum</th>
                <th>Annual rate</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.label}>
                  <th scope="row">{c.label}</th>
                  <td>{c.statementDate?.value ?? 'Not found'}</td>
                  {[c.balance, c.minimum, c.rate].map((field, i) => (
                    <td key={i}>
                      {field ? (
                        <>
                          {i === 2 ? field.value + '%' : gbp(field.value, true)}
                          <br />
                          <small>p. {field.page}</small>
                        </>
                      ) : (
                        'Not found'
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="hint">
        Estimates assume fixed rates and minimum payments, no new fees or spending, and the same total budget
        until all cards are clear.
      </p>
    </section>
  );
}

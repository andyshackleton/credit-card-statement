import { dayNumber, todayUK } from './reminders.mjs';
import { mixedRates } from './saved-plan.mjs';
import { useState } from 'react';
import { Input } from './arc/input/input';
import { ResultsNote } from './ResultsNote';
import { projectPayoff, statementDay, paymentForMonths } from '../public/payoff.mjs';
import { example } from './sample.mjs';
import { Calculator, Info } from 'lucide-react';
export const gbp = (v, fixed = false) =>
  v == null
    ? 'Not found'
    : v.toLocaleString('en-GB', {
        style: 'currency',
        currency: 'GBP',
        minimumFractionDigits: fixed || v % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      });
const months = (n) => n + ' month' + (n === 1 ? '' : 's');
export function Chart({ a, b, base, pay, compare = base !== pay, scenario = false, draftPlan = false }) {
  const end = Math.max(a.months, b.months);
  const line = (d) =>
    d.balances
      .map((y, x) => (x ? 'L' : 'M') + (x / end) * 420 + ',' + (155 - (150 * y) / d.balances[0]))
      .join(' ');
  return (
    <div className="chart">
      <div className={!compare ? 'legend singleLine' : 'legend'}>
        {compare && (
          <span>
            {scenario ? 'Saved · ' : ''}
            {gbp(base)}
            {scenario ? '' : ' a month'}
          </span>
        )}
        <span>
          {scenario ? (compare ? 'New · ' : draftPlan ? 'Draft · ' : 'Saved · ') : ''}
          {gbp(pay)}
          {scenario ? ' initially' : ' a month'}
        </span>
      </div>
      <div className="plot">
        <span>{gbp(b.balances[0])}</span>
        <span>£0</span>
        <svg
          role="img"
          aria-label={
            (scenario ? 'Combined balances reach zero in ' : gbp(pay) + ' a month clears the balance in ') +
            months(b.months) +
            (compare
              ? ' compared with ' +
                months(a.months) +
                (scenario ? ' in the saved scenario' : ' at ' + gbp(base))
              : '')
          }
          preserveAspectRatio="none"
          viewBox="0 0 420 160"
        >
          <defs>
            <linearGradient id="under" x2="0" y2="1">
              <stop stopColor="#ac7bc9" stopOpacity=".35" />
              <stop offset="1" stopColor="#ac7bc9" stopOpacity=".025" />
            </linearGradient>
          </defs>
          {[5, 55, 105, 155].map((y) => (
            <path key={y} d={'M0 ' + y + 'H420'} stroke="#e9e2ec" strokeDasharray="4 4" />
          ))}
          <path d={line(b) + 'V155H0Z'} fill="url(#under)" />
          <path d={line(a)} stroke="#a098b1" strokeWidth="2.5" fill="none" strokeDasharray="6 6" />
          <path d={line(b)} stroke="#793b99" strokeWidth="3.5" fill="none" strokeLinejoin="round" />
          <circle cx={(420 * b.months) / end} cy="155" r="5" fill="#783995" />
        </svg>
      </div>
      <div className="spread axis">
        <span>Start</span>
        <span>{months(end)}</span>
      </div>
    </div>
  );
}
export function Plan({ data, saved = null }) {
  const sample = data === example,
    m = data.metrics,
    balance = m.balance?.value,
    minimum = m.minimum?.value;
  const first = data.rates.find((r) => r.label === 'Purchases');
  const rate = sample ? 24.9 : first?.value,
    basis = sample ? undefined : first?.basis;
  const today = todayUK();
  const due = statementDay(m.due?.value),
    date = statementDay(m.statementDate?.value);
  const age = date && today - dayNumber(date);
  const stale = !sample && ((due && dayNumber(due) < today) || age < 0 || age > 45);
  const mixed = !sample && mixedRates(data);
  if (
    stale ||
    mixed ||
    (!sample && (!date || data.conflicts.length)) ||
    minimum > balance ||
    !(balance > 0) ||
    !(minimum > 0) ||
    rate == null
  )
    return (
      <section className="empty">
        <Info />
        <h2>Repayment comparison unavailable</h2>
        <p>
          {stale
            ? 'Check the statement date. Choose a recent statement dated today or earlier.'
            : mixed
              ? 'We couldn’t confirm one standard rate for this balance. An estimate could be misleading.'
              : balance === 0
                ? 'There is no balance to repay on this statement.'
                : 'We need a positive balance, a minimum payment and a single annual purchase rate.'}
        </p>
      </section>
    );
  return <CalculatorPanel {...{ balance, minimum, rate, basis, sample, saved, due }} />;
}

function CalculatorPanel({ balance, minimum, rate, basis, sample, saved, due }) {
  const [first, setFirst] = useState(sample ? '350' : saved == null ? '' : String(saved / 100));
  const [second, setSecond] = useState('');
  const [goal, setGoal] = useState(false);
  const [term, setTerm] = useState('');
  const max = paymentForMonths(balance, rate, 1, basis);
  const valid = (value) =>
    /^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= minimum && Number(value) <= max;
  const inRange = 'Enter between ' + gbp(minimum) + ' and ' + gbp(max) + '.';
  const forTerm =
    /^[1-9]\d{0,2}$/.test(term) && Number(term) <= 600
      ? paymentForMonths(balance, rate, Number(term), basis)
      : null;
  const other = goal ? forTerm : second;
  const rows = [first, other].filter(valid).map((value) => ({
    payment: Number(value),
    ...projectPayoff(balance, rate, Number(value), basis),
  }));
  const complete = rows.filter((r) => r.status === 'complete');
  const [a, b] = complete;
  const start = due || new Date();
  const finish = (count) =>
    new Date(start.getFullYear(), start.getMonth() + count - 1, 1).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
    });
  return (
    <div className="plan">
      <div className="controls">
        <div className="eyebrow">
          <Calculator />
          {sample ? 'Fictional example' : 'Compare repayments'}
        </div>
        <h2>How do payments compare?</h2>
        <p className="hint">
          Statement minimum {gbp(minimum, true)}. Choose a monthly amount and, if you like, a second scenario.
        </p>
        <div className="field">
          <Input
            label="Monthly payment (£)"
            value={first}
            inputMode="decimal"
            onChange={(e) => setFirst(e.target.value)}
            error={first && !valid(first) ? inRange : undefined}
          />
        </div>
        <div className="seg">
          <button aria-pressed={!goal} onClick={() => setGoal(false)}>
            Another amount
          </button>
          <button aria-pressed={goal} onClick={() => setGoal(true)}>
            Time to clear
          </button>
        </div>
        <div className="field">
          {goal ? (
            <>
              <Input
                label="Number of months"
                inputMode="numeric"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                error={term && !forTerm ? 'Enter a whole number from 1 to 600.' : undefined}
              />
              {forTerm && (
                <p className="hint">
                  {forTerm < minimum
                    ? 'That duration would give a payment below the statement minimum.'
                    : 'Estimated monthly amount for this duration · ' + gbp(forTerm, true)}
                </p>
              )}
            </>
          ) : (
            <>
              <Input
                label="Second monthly payment (£)"
                inputMode="decimal"
                value={second}
                onChange={(e) => setSecond(e.target.value)}
                error={second && !valid(second) ? inRange : undefined}
              />
              {valid(first) && (
                <input
                  type="range"
                  min={minimum}
                  max={max}
                  step="0.01"
                  aria-label="Adjust second monthly payment"
                  value={valid(second) ? second : first}
                  style={{
                    '--pc':
                      ((Number(valid(second) ? second : first) - minimum) / Math.max(0.01, max - minimum)) *
                        100 +
                      '%',
                  }}
                  onChange={(e) => setSecond(e.target.value)}
                />
              )}
            </>
          )}
        </div>
      </div>
      <div className="result">
        <div aria-live="polite">
          {!rows.length && <p>Choose an amount or duration to see an estimate.</p>}
          {b && (
            <p>
              Estimated difference · {gbp(Math.abs(a.interest - b.interest), true)} in interest ·{' '}
              {months(Math.abs(a.months - b.months))}
            </p>
          )}
          {rows.map((row, i) => (
            <p key={i}>
              <b>{gbp(row.payment)} a month</b> ·{' '}
              {row.status === 'complete'
                ? months(row.months) +
                  ' · ' +
                  gbp(row.interest, true) +
                  ' interest · ' +
                  gbp(row.total, true) +
                  ' total · estimated finish ' +
                  finish(row.months)
                : row.status === 'no-progress'
                  ? 'This amount would not reduce the balance.'
                  : 'Beyond the 50-year estimate.'}
            </p>
          ))}
        </div>
        {a && <Chart a={a} b={b || a} base={a.payment} pay={(b || a).payment} />}
      </div>
      <small className="assumptions">
        Starting in {finish(1)}. Estimates assume one fixed {rate}%{' '}
        {basis === 'effective' ? 'effective' : 'simple'} annual rate, monthly interest, fixed payments and no
        new spending or fees. Actual interest and minimums may vary.
      </small>
      <ResultsNote />
    </div>
  );
}

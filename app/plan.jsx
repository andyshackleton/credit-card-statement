import { useState, useEffect } from 'react';
import { Input } from './arc/input/input';
import { Button } from './arc/button/button';
import { projectPayoff, statementDay, monthlyInterestRate, paymentForMonths } from '../public/payoff.mjs';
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
export function Chart({ a, b, base, pay, compare = base !== pay, scenario = false }) {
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
          {scenario ? (compare ? 'New · ' : 'Saved · ') : ''}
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
export function Plan({
  data = example,
  standalone = false,
  onEstimate,
  choose,
  more,
  initialExtra = 0,
  draft,
  onDraft,
  saved = null,
}) {
  const sample = data === example,
    m = data.metrics,
    balance = m.balance?.value,
    minimum = m.minimum?.value;
  const rates = data.rates.filter((r) => r.label !== 'Default fees'),
    first = rates[0];
  const rate = sample ? 24.9 : first?.value,
    basis = sample ? undefined : first?.basis;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = statementDay(m.due?.value),
    date = statementDay(m.statementDate?.value);
  const stale = !sample && ((due && due < today) || (date && today - date > 45 * 86400000));
  const mixed =
    !sample &&
    (data.comparison?.promotional ||
      m.promoEnd ||
      data.conflicts.includes('rates') ||
      data.conflicts.includes('promoEnd') ||
      rates.some((r) => monthlyInterestRate(r.value, r.basis) !== monthlyInterestRate(rate, basis)));
  if (stale || mixed || !(balance > 0) || !(minimum > 0) || rate == null)
    return (
      <section className="empty">
        <Info />
        <h2>Repayment comparison unavailable</h2>
        <p>
          {stale
            ? 'This statement may be out of date. Choose a recent statement to compare payments.'
            : mixed
              ? 'This statement has a promotion or more than one rate. A single rate could give a misleading estimate.'
              : balance === 0
                ? 'There is no balance to repay on this statement.'
                : 'We need a positive balance, a minimum payment and a single borrowing rate.'}
        </p>
      </section>
    );
  return (
    <CalculatorPanel
      {...{
        balance,
        minimum,
        rate,
        basis,
        sample,
        standalone,
        choose,
        more,
        initialExtra,
        draft,
        onDraft,
        saved,
        due,
        onEstimate,
      }}
    />
  );
}
function CalculatorPanel({
  balance,
  minimum,
  rate,
  basis,
  sample,
  standalone,
  choose,
  more,
  initialExtra,
  draft,
  onDraft,
  saved,
  due,
  onEstimate,
}) {
  const one = paymentForMonths(balance, rate, 1, basis);
  minimum = Math.min(minimum, one);
  const start = sample ? 350 : saved == null ? '' : saved / 100;
  const [base, setBase] = useState(draft?.base ?? String(start)),
    [extra, setExtra] = useState(draft?.extra ?? initialExtra),
    [goal, setGoal] = useState(draft?.goal ?? false),
    [target, setTarget] = useState(draft?.target ?? 6);
  const n = Number(base),
    valid = /^\d+(\.\d{1,2})?$/.test(base) && n >= minimum && n <= one;
  const [fullRange, setFullRange] = useState(draft?.fullRange ?? false);
  useEffect(() => {
    onDraft?.({ base, extra, goal, target, fullRange });
  }, [base, extra, goal, target, fullRange, onDraft]);
  const fullMax = Math.max(0, Math.floor((one - n) / 5) * 5) || 0;
  const max = fullRange ? fullMax : Math.min(250, fullMax);
  const a = valid && projectPayoff(balance, rate, n, basis);
  const limit = a.months || 600,
    term = Math.min(target, limit);
  const diff = Math.min(extra, max),
    pay =
      goal && valid
        ? Math.max(n, paymentForMonths(balance, rate, term, basis))
        : Math.round((n + diff) * 100) / 100;
  const b = valid && projectPayoff(balance, rate, pay, basis);
  const ready = a.status === 'complete' && b.status === 'complete';
  const time = ready ? a.months - b.months : 0;
  const adjustedMonths = b.months,
    adjustedInterest = b.interest;
  useEffect(() => {
    if (onEstimate)
      onEstimate(
        adjustedMonths ? { months: adjustedMonths, interest: adjustedInterest, payment: pay } : null,
      );
  }, [adjustedMonths, adjustedInterest, pay, onEstimate]);
  const first = due || new Date();
  const finish = (count) =>
    new Date(first.getFullYear(), first.getMonth() + count - 1, 1).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
    });
  return (
    <div className="plan">
      <div className="controls">
        <div className="eyebrow">
          <Calculator />
          {sample ? 'Repayment example' : 'Compare repayments'}
        </div>
        {standalone ? (
          <h2>{goal ? 'When could you clear it?' : 'How do payments compare?'}</h2>
        ) : (
          <h2>
            Compare <em>payments.</em>
          </h2>
        )}
        {!standalone && (
          <p>
            Start at £350 a month on a sample £2,400 balance. Move the slider to see how much time and
            interest you could save.
          </p>
        )}
        {standalone && (
          <div className="field">
            <Input
              label="Starting monthly payment (£)"
              value={base}
              inputMode="decimal"
              onChange={(e) => setBase(e.currentTarget.value)}
              error={
                base && !valid
                  ? 'Enter an amount between ' + gbp(minimum) + ' and ' + gbp(one) + '.'
                  : undefined
              }
            />
          </div>
        )}
        {standalone && (
          <div className="seg">
            <button aria-pressed={!goal} onClick={() => setGoal(false)}>
              Extra payment
            </button>
            <button aria-pressed={goal} onClick={() => setGoal(true)}>
              Time to clear
            </button>
          </div>
        )}
        {valid && goal && (
          <>
            <div className="spread rangeLabel">
              <label htmlFor="term">Clear within</label>
              <output htmlFor="term">{months(term)}</output>
            </div>
            <input
              id="term"
              type="range"
              min="1"
              max={limit}
              value={term}
              disabled={limit === 1}
              style={{ '--pc': (100 * (term - 1)) / Math.max(1, limit - 1) + '%' }}
              onChange={(e) => setTarget(+e.target.value)}
            />
            <p className="hint">
              Estimated monthly payment <b>{gbp(pay, true)}</b>
            </p>
          </>
        )}
        {!goal && valid && max > 0 && (
          <>
            <div className="spread rangeLabel">
              <label htmlFor="extra">Extra each month</label>
              <output htmlFor="extra">+{gbp(diff)}</output>
            </div>
            <input
              id="extra"
              type="range"
              aria-valuetext={gbp(diff) + ' extra a month'}
              min="0"
              max={max}
              step="5"
              value={diff}
              style={{ '--pc': (100 * diff) / max + '%' }}
              onChange={(e) => setExtra(Number(e.target.value))}
            />
            <div className="spread axis">
              <span>£0</span>
              {standalone && fullMax > 250 && (
                <button
                  className="link"
                  onClick={() => {
                    setFullRange(!fullRange);
                    if (fullRange) setExtra(Math.min(extra, 250));
                  }}
                >
                  {fullRange ? 'Show up to £250' : 'Show full range'}
                </button>
              )}
              <span>{gbp(max)}</span>
            </div>
          </>
        )}
        {standalone && !sample && (
          <p className="hint">
            Statement minimum {gbp(minimum, true)}. The starting payment stays fixed each month.
          </p>
        )}
        {!goal && valid && !max && (
          <p>There’s less than £5 left to add before you’d clear this balance in one payment.</p>
        )}
        {!standalone && (
          <div className="exampleActions">
            <Button className="cta compact" onClick={choose}>
              Use my statement
            </Button>
            <button className="link" onClick={() => more(diff)}>
              Try the full example
            </button>
          </div>
        )}
      </div>
      <div className="result">
        {ready ? (
          <>
            <div className="summary" aria-live="polite">
              <div>
                <span>{pay === n ? 'Estimated interest' : 'Interest difference'}</span>
                <strong>{gbp(pay === n ? a.interest : a.interest - b.interest, true)}</strong>
              </div>
              <div>
                <span>{pay === n ? 'Estimated time' : 'Time difference'}</span>
                <strong>{months(pay === n ? a.months : time)}</strong>
              </div>
            </div>
            <Chart {...{ a, b, base: n, pay }} />
            <div className="comparison">
              {[
                [n, a],
                [pay, b],
              ]
                .slice(0, pay === n ? 1 : 2)
                .map(([payment, item], i) => (
                  <div key={i}>
                    <b>{gbp(payment)}/mo</b>
                    <span>{months(item.months)}</span>
                    <span>{gbp(item.interest, true)} interest</span>
                  </div>
                ))}
            </div>
          </>
        ) : (
          <p role="status">
            {!valid
              ? 'Enter a monthly payment to see the estimate. You choose the figures.'
              : b.status === 'complete'
                ? 'The higher payment could clear this balance in ' +
                  months(b.months) +
                  '. The starting payment would not clear it within 50 years.'
                : a.status === 'no-progress'
                  ? 'This starting payment would not cover the estimated interest.'
                  : 'This estimate exceeds 50 years.'}
          </p>
        )}
        {standalone && valid && (
          <div className="payoffDates">
            {[
              [a, 'Starting payment'],
              [b, 'Adjusted payment'],
            ]
              .slice(0, pay === n ? 1 : 2)
              .map(([plan, label]) => (
                <div key={label}>
                  <b>{label}</b>
                  {plan.months ? (
                    <>
                      <span>Clear by {finish(plan.months)}</span>
                      <span>{gbp(plan.total, true)} total</span>
                    </>
                  ) : (
                    <span>Beyond the estimate</span>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>
      <small className="assumptions">
        {standalone && <>Starting in {finish(1)}. </>}Estimates assume a single {rate}%{' '}
        {basis === 'effective' ? 'effective' : 'simple'} annual rate on the whole balance, fixed monthly
        payments and no new spending or fees. {sample ? 'The example uses the purchase rate only. ' : ''}
        Actual interest and minimum payments may vary.
      </small>
    </div>
  );
}

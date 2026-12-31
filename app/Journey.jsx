import { ArrowRight, ChartSpline, CalendarDays, RotateCcw, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Button } from './arc/button/button';
import { Chart, gbp } from './plan';
import { history, original, forecast, monthName, forTarget } from './journey.mjs';

const latest = history.length - 1;
const december = history[latest];
const opening = history[0].opening;
const start = forecast(december, original.payment);

function Progress({ month, select, plan, jump }) {
  const row = history[month];
  const change = row.closing - row.opening;
  const current = forecast(row, original.payment);
  const previous = month > 0 && forecast(history[month - 1], original.payment);
  const moved = previous && previous.finish !== current.finish;
  const revised = month === latest && (plan.payment !== original.payment || plan.target !== original.target);
  const estimate = forecast(december, plan.payment);
  const insight = [
    'Of your ' +
      gbp(row.paid) +
      ' payment, ' +
      gbp(row.spent + row.charges) +
      ' covered spending and interest.',
    'You spent ' +
      gbp(history[0].spent - row.spent) +
      ' less than in July. Your balance fell faster even with a smaller payment.',
    'Your balance fell below £3,000 for the first time in this example.',
    'Spending fell below £100. Your payment reduced the balance by ' + gbp(-change) + '.',
    'Your biggest payment so far cut the balance by ' + gbp(-change) + '.',
    'You paid ' + gbp(row.paid) + ', but spending and interest added ' + gbp(row.spent + row.charges) + '.',
  ][month];
  return (
    <div className="journeyGrid">
      <div className="history">
        <h3>{gbp(opening - december.closing)} less to pay off</h3>
        <p>
          From {gbp(opening)} at the start of July to {gbp(december.closing)} at the end of December.
        </p>
        <div className="bars" role="group" aria-label="Choose a statement by closing balance">
          {history.map(({ name, closing }, i) => (
            <button
              type="button"
              key={name}
              aria-label={name + ' ' + gbp(closing)}
              aria-pressed={month === i}
              onClick={() => select(i)}
            >
              <span>{gbp(closing)}</span>
              <i style={{ height: (72 * closing) / opening + '%' }} />
              <b>{name.slice(0, 3)}</b>
            </button>
          ))}
        </div>
        <p className="hint">Select a month to see what changed.</p>
      </div>
      <section className="detail" aria-live="polite">
        <div className="spread">
          <h3>{row.name}</h3>
          <span className="delta">
            {change > 0 ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
            {gbp(Math.abs(change))} {change > 0 ? 'higher' : 'lower'}
          </span>
        </div>
        <dl>
          {[
            ['Opening balance', gbp(row.opening)],
            ['Spending after refunds', '+' + gbp(row.spent, true)],
            ['Interest and fees', '+' + gbp(row.charges, true)],
            ['Payment', '−' + gbp(row.paid)],
            ['Closing balance', gbp(row.closing)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>
          {insight}{' '}
          {moved
            ? 'At ' +
              gbp(original.payment) +
              ' a month, the estimated finish moved from ' +
              previous.date +
              ' to ' +
              current.date +
              '.'
            : 'At ' + gbp(original.payment) + ' a month, you were on track for ' + current.date + '.'}
        </p>
        {revised && (
          <p className="revised">
            With your updated plan of {gbp(plan.payment)} a month, you could finish in {estimate.date}.{' '}
            {estimate.finish <= plan.target
              ? 'That meets your target.'
              : 'That’s later than your ' + monthName(plan.target) + ' target.'}
          </p>
        )}
        <Button className="cta compact" onClick={() => jump('plan')}>
          {month === latest ? 'Review my plan' : 'Review December’s plan'}
          <ArrowRight size={17} />
        </Button>
      </section>
    </div>
  );
}

function MyPlan({ draft, edit, apply, plan }) {
  const { payment, target } = draft;
  const estimate = forecast(december, payment);
  const gap = estimate.finish - target;
  const saving = start.interest - estimate.interest;
  const targetPayment = forTarget(december, target);
  const changed = payment !== plan.payment || target !== plan.target;
  return (
    <div className="journeyGrid">
      <div className="planInputs">
        <h3>When could I clear it?</h3>
        <p>
          December ended at {gbp(december.closing)}. At {gbp(original.payment)} a month, the estimate moved
          from {forecast(history[latest - 1], original.payment).date} to {start.date}.
        </p>
        <label className="spread target">
          My target
          <select value={target} onChange={(e) => edit({ ...draft, target: Number(e.target.value) })}>
            {Array.from({ length: 10 }, (_, i) => i + 2).map((n) => (
              <option key={n} value={n}>
                {monthName(n)}
              </option>
            ))}
          </select>
        </label>
        <div className="spread rangeLabel">
          <label htmlFor="draft">Monthly payment</label>
          <output htmlFor="draft">{gbp(payment)}</output>
        </div>
        <input
          id="draft"
          type="range"
          min="100"
          max="900"
          value={payment}
          style={{ '--pc': (payment - 100) / 8 + '%' }}
          onChange={(e) => edit({ ...draft, payment: Number(e.target.value) })}
        />
        <div className="spread axis">
          <span>£100</span>
          <span>£900</span>
        </div>
        {payment === targetPayment ? (
          <button className="link tryGoal" onClick={() => edit({ ...draft, payment: original.payment })}>
            Compare with {gbp(original.payment)} a month <ArrowRight size={16} />
          </button>
        ) : (
          <button className="link tryGoal" onClick={() => edit({ ...draft, payment: targetPayment })}>
            Try {gbp(targetPayment)} for {monthName(target)} <ArrowRight size={16} />
          </button>
        )}
      </div>
      <section className="detail projection">
        <div aria-live="polite">
          <p>Estimated debt-free date</p>
          <h3>{estimate.date}</h3>
          <p className="timing">
            {gap === 0
              ? 'On target'
              : Math.abs(gap) +
                ' month' +
                (Math.abs(gap) === 1 ? '' : 's') +
                (gap > 0 ? ' after target' : ' ahead of target')}{' '}
            · {gbp(estimate.interest, true)} interest
          </p>
        </div>
        <Chart a={start} b={estimate} base={original.payment} pay={payment} />
        {payment === original.payment ? (
          <p>Adjust the payment to compare interest costs.</p>
        ) : (
          <>
            <p>
              {gbp(Math.abs(saving), true)} {saving > 0 ? 'less' : 'more'} interest than paying{' '}
              {gbp(original.payment)} a month.
            </p>
          </>
        )}
        <Button className="cta compact" onClick={apply}>
          {changed ? 'Apply to sample plan' : 'Back to My Progress'}
          <ArrowRight size={17} />
        </Button>
      </section>
    </div>
  );
}

export function Journey({ view, jump, model, update, report, choose }) {
  const { month, plan, draft } = model;
  const progress = view === 'progress';
  function change(values) {
    update({ ...model, ...values });
  }
  return (
    <>
      <div className="journeyTitle">
        <div className="eyebrow">
          <CalendarDays />
          Six sample statements · Jul – Dec 2026
        </div>
        <h2>
          Is my balance going <em>down?</em>
        </h2>
        <p>
          Each month, check what changed and see if you’re still on track. Try it with six statements from one
          fictional card.
        </p>
      </div>
      <div className="journey" id="journey" tabIndex={-1}>
        <div className="journeyBar">
          <div className="seg" role="group" aria-label="Six-month example">
            <button aria-pressed={progress} onClick={() => jump('progress')}>
              <ChartSpline size={17} />
              My Progress
            </button>
            <button aria-pressed={!progress} onClick={() => jump('plan')}>
              <CalendarDays size={17} />
              My Plan
            </button>
          </div>
          <span>
            Sample ·{' '}
            {progress
              ? gbp(plan.payment) + '/month · Goal ' + monthName(plan.target)
              : 'December 2026 · ' + gbp(december.closing) + ' balance'}
          </span>
        </div>
        {progress ? (
          <Progress month={month} select={(month) => change({ month })} plan={plan} jump={jump} />
        ) : (
          <MyPlan
            draft={draft}
            edit={(draft) => change({ draft })}
            plan={plan}
            apply={() => {
              change({ month: latest, plan: draft });
              jump('progress');
            }}
          />
        )}
        <div className="journeyEnd">
          <p>
            Estimates assume a fixed {december.rate}% annual rate, monthly payments and no new spending or
            fees. Changes only affect this example.
          </p>
          <button
            className="link"
            onClick={() => {
              update(initialModel);
              jump('progress');
            }}
          >
            <RotateCcw size={15} />
            Reset sample
          </button>
        </div>
      </div>
      <div className="realReport">
        <p>
          <strong>Ready to check your own card?</strong> Your PDF opens a private, one-statement report. Your
          history isn’t saved.
        </p>
        <button className="link" onClick={report}>
          Open December report
        </button>
        <Button className="alt compact" variant="secondary" onClick={choose}>
          Use my statement
        </Button>
      </div>
    </>
  );
}
export const initialModel = { month: latest, plan: original, draft: original };

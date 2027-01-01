import { ResultsNote } from './ResultsNote';
import {
  ArrowRight,
  ChartSpline,
  CalendarDays,
  RotateCcw,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Files,
  FileText,
} from 'lucide-react';
import { Button } from './arc/button/button';
import { Chart, gbp } from './plan';
import { history, original, forecast, monthName, forTarget } from './journey.mjs';

const latest = history.length - 1;
const december = history[latest];
const opening = history[0].opening;
const start = forecast(december, original.payment);

function Progress({ month, select, plan, jump, plus, switchTier }) {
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
      {plus ? (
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
      ) : (
        <div className="history singleMonth">
          <div className="eyebrow">
            <FileText />
            December 2026 · Sample
          </div>
          <h3>Why did my balance rise?</h3>
          <p>
            Your payment was {gbp(december.paid)}. Net spending and interest totalled{' '}
            {gbp(december.spent + december.charges)}.
          </p>
          <div className="flow">
            {[
              ['Spending and interest', december.spent + december.charges],
              ['Payment', december.paid],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="spread">
                  <span>{label}</span>
                  <b>{gbp(value)}</b>
                </div>
                <i style={{ width: (100 * value) / (december.spent + december.charges) + '%' }} />
              </div>
            ))}
          </div>
          <button className="link addEarlier" onClick={() => switchTier(true)}>
            <Files size={17} />
            Add five earlier months with Plus
            <ArrowRight size={15} />
          </button>
        </div>
      )}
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
          {plus ? (
            <>
              {insight}{' '}
              {moved
                ? 'At the same ' +
                  gbp(original.payment) +
                  ' a month, the estimated finish changed from ' +
                  previous.date +
                  ' to ' +
                  current.date +
                  '.'
                : 'At ' + gbp(original.payment) + ' a month, the estimated finish was ' + current.date + '.'}
            </>
          ) : (
            <>The statement shows a minimum payment of {gbp(december.minimum)} due on 25 January 2027.</>
          )}
        </p>
        {plus && revised && (
          <p className="revised">
            Your saved example of {gbp(plan.payment)} a month gives an estimated finish in {estimate.date}.
            Your target is {monthName(plan.target)}.
          </p>
        )}
        <Button className="cta compact" onClick={() => jump('plan')}>
          {month === latest ? 'Explore My Plan' : 'Explore December’s plan'}
          <ArrowRight size={17} />
        </Button>
      </section>
    </div>
  );
}

function MyPlan({ draft, edit, apply, plan, plus }) {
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
          {plus ? (
            <>
              At {gbp(original.payment)} a month, November’s balance gave a finish date of{' '}
              {forecast(history[latest - 1], original.payment).date}. December’s gives {start.date}.
            </>
          ) : (
            <>
              Explore December’s {gbp(december.closing)} balance. Move the slider to see how the time and
              interest change.
            </>
          )}
        </p>
        {plus && (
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
        )}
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
        {plus && (
          <p className="goalMath">
            For the selected date, the estimated fixed payment is {gbp(targetPayment)} a month, rounded up to
            the nearest pound.
          </p>
        )}
      </div>
      <section className="detail projection">
        <div aria-live="polite">
          <p>Estimated finish date</p>
          <h3>{estimate.date}</h3>
          <p className="timing">
            {!plus
              ? estimate.months + ' months'
              : gap === 0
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
          {plus && changed ? 'Save sample scenario' : 'Back to My Progress'}
          <ArrowRight size={17} />
        </Button>
      </section>
    </div>
  );
}

export function Journey({
  view,
  jump,
  model,
  update,
  report,
  choose,
  plusLabel,
  plus,
  switchTier,
  cards,
  preview,
}) {
  const { month, plan, draft } = model;
  const progress = view === 'progress';
  function change(values) {
    update({ ...model, ...values });
  }
  return (
    <>
      <div className="journeyTitle">
        <div className="eyebrow">
          <Files />
          Statement Check Free &amp; Plus
        </div>
        <h2>
          One month or <em>the bigger picture?</em>
        </h2>
        <p>Switch between Free and Plus using the same sample card. Both include My Progress and My Plan.</p>
      </div>
      <div id="journey" tabIndex={-1} className="demoWrap">
        <div className="editions" role="group" aria-label="Compare sample versions">
          {[false, true].map((p) => {
            const Marker = p === plus ? CheckCircle2 : Circle;
            return (
              <button key={String(p)} aria-pressed={plus === p} onClick={() => switchTier(p)}>
                <span className="spread">
                  <strong>
                    Statement Check <em>{p ? 'Plus' : 'Free'}</em>
                  </strong>
                  <Marker size={22} />
                </span>
                <span>
                  {p
                    ? 'Add several PDFs at once and track all your cards.'
                    : 'Three checks a month, one statement at a time.'}
                </span>
                <b>{p ? 'Proposed · £2.99/mo or £24.99/yr' : '£0 · Verified email'}</b>
              </button>
            );
          })}
        </div>
        <div className="journey">
          <div className="journeyBar">
            <div className="seg" role="group" aria-label="Sample features">
              <button aria-pressed={progress} onClick={() => jump('progress')}>
                <ChartSpline size={17} />
                My Progress
              </button>
              <button aria-pressed={!progress} onClick={() => jump('plan')}>
                <CalendarDays size={17} />
                My Plan
              </button>
            </div>
            <span>{plus ? 'Plus sample · Jul – Dec 2026' : 'Free sample · Dec 2026'}</span>
          </div>
          {progress ? (
            <Progress
              plus={plus}
              switchTier={switchTier}
              month={plus ? month : latest}
              select={(month) => change({ month })}
              plan={plan}
              jump={jump}
            />
          ) : (
            <MyPlan
              plus={plus}
              draft={plus ? draft : model.freeDraft}
              edit={(draft) => change(plus ? { draft } : { freeDraft: draft })}
              plan={plan}
              apply={() => {
                if (plus) change({ month: latest, plan: draft });
                jump('progress');
              }}
            />
          )}
          {plus && progress && (
            <div className="sampleTotals">
              {[
                ['Payments', history.reduce((s, r) => s + r.paid, 0)],
                ['Spending after refunds', history.reduce((s, r) => s + r.spent, 0)],
                ['Interest and fees', history.reduce((s, r) => s + r.charges, 0)],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{gbp(value, true)}</strong>
                </div>
              ))}
            </div>
          )}
          {!progress && <ResultsNote />}
          <div className="journeyEnd">
            <p>
              Estimates assume a fixed {december.rate}% annual rate, monthly payments and no new spending or
              fees. This example uses fictional statements.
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
      </div>
      <div className="realReport">
        <p>
          <strong>{plus ? 'See all three cards together' : 'Try the Free sign-in journey'}</strong>
          {plus
            ? 'Explore a fictional Plus account and add January statements.'
            : 'Test three checks per verified email. This demo sends no email.'}
        </p>
        <button className="link" onClick={plus ? cards : report}>
          {plus ? 'Compare two sample cards' : 'Full December report'}
        </button>
        <Button className="cta compact" onClick={preview}>
          {plus ? 'Try Plus demo' : 'Try Free demo'}
        </Button>
      </div>
      <div className="localLink">
        {plus && plusLabel ? 'Multiple cards or months?' : 'Ready to check a statement?'}{' '}
        <button className="link" onClick={choose}>
          {plus && plusLabel ? plusLabel : 'Choose my PDF'}
        </button>
      </div>
    </>
  );
}
export const initialModel = { month: latest, plan: original, draft: original, freeDraft: original };

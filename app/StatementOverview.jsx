import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronRight } from 'lucide-react';
import { gbp } from './plan';
import { balanceSteps } from './statement-view.mjs';

const metrics = [
  ['closing', 'Balance'],
  ['spent', 'Spending'],
  ['charges', 'Interest'],
];

export function MetricSelect({ metric, setMetric }) {
  return (
    <div className="metricSelect" role="group" aria-label="Chart metric">
      {metrics.map(([key, title]) => (
        <button key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}>
          {title}
        </button>
      ))}
    </div>
  );
}
export function CardIcon({ id }) {
  return (
    <span aria-hidden="true" className={'miniCard tone' + id}>
      <i />
    </span>
  );
}
export function Change({ amount }) {
  const Icon = amount > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={'movement ' + (amount < 0 ? 'down' : '')}>
      {amount !== 0 && <Icon size={16} />}
      {amount === 0
        ? 'Unchanged'
        : gbp(Math.round(Math.abs(amount) * 100) / 100) + (amount < 0 ? ' lower' : ' higher')}
    </span>
  );
}

function BalanceBridge({ row, steps }) {
  const [active, select] = useState(null);
  const max = Math.max(steps[1].to, 1);
  const long = steps.some((s) => gbp(s.value).length > 7);
  return (
    <>
      <div
        role="group"
        aria-label="Explore the balance change"
        className={'balanceBridge' + (long ? ' wideNumbers' : '')}
      >
        {steps.map(({ label, value, from, to }, i) => {
          const low = (Math.min(from, to) * 100) / max;
          const high = (Math.max(from, to) * 100) / max;
          const amount = (i === 1 && value > 0 ? '+' : '') + gbp(value || 0);
          return (
            <button
              key={label}
              aria-label={label + ' ' + amount}
              aria-pressed={active === i}
              onClick={() => select(active === i ? null : i)}
            >
              <span
                className="stepPlot"
                style={{ '--low': low + '%', '--high': high + '%', '--join': (to * 100) / max + '%' }}
              >
                <i />
                <b>{amount}</b>
              </span>
              <span className="stepName">{label}</span>
            </button>
          );
        })}
      </div>
      <p className="bridgeNote" aria-live="polite">
        {active != null ? (
          steps[active].description
        ) : (
          <>
            You paid <b>{gbp(row.paid)}</b>. Spending and charges added <b>{gbp(steps[1].value)}</b> after
            refunds.
          </>
        )}
      </p>
    </>
  );
}

function Share({ row, total, metric }) {
  const amount = row[metric];
  const percent = total > 0 ? (amount / total) * 100 : 0;
  const label = metric === 'spent' ? 'Spending' : 'Interest';
  const rest = Math.round((total - amount) * 100) / 100;
  const share = percent.toLocaleString('en-GB', { maximumFractionDigits: 1 }) + '%';
  return (
    <>
      <div className="shareChart">
        <div className="shareWheel" style={{ '--share': percent + '%' }} aria-hidden="true">
          <b>{share}</b>
        </div>
        <dl>
          {[
            [label, amount],
            [
              Math.round((row.spent + row.charges) * 100) === Math.round(total * 100)
                ? metric === 'spent'
                  ? 'Interest'
                  : 'Spending'
                : 'Other additions',
              rest,
            ],
          ].map(([term, n]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{gbp(n, true)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="bridgeNote">
        {total > 0 ? (
          <>
            {label} accounted for <b>{share}</b> of the {gbp(total)} added this month.
          </>
        ) : (
          'No spending or charges were added this month.'
        )}
      </p>
    </>
  );
}

export function StatementOverview({ row, card = 0, name, period, plan }) {
  const [metric, setMetric] = useState('closing');
  return (
    <section className="pane overviewPane singleOverview" aria-label="Statement overview">
      <div className="singleTop">
        <span>
          <CardIcon id={card} />
          {name}
        </span>
        <span>{period}</span>
      </div>
      <MetricSelect {...{ metric, setMetric }} />
      <StatementSummary {...{ row, metric, plan }} />
    </section>
  );
}

export function StatementSummary({ row, metric, plan }) {
  const change = Math.round((row.closing - row.opening) * 100) / 100;
  const steps = balanceSteps(row);
  const due =
    row.due instanceof Date
      ? row.due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : row.due;
  return (
    <>
      <div className="singleMetric" aria-live="polite">
        <p>
          {metric === 'closing'
            ? 'Closing balance'
            : metric === 'spent'
              ? 'Spending after refunds'
              : 'Interest charged'}
        </p>
        <div>
          <strong>{gbp(row[metric])}</strong>
          {metric === 'closing' && <Change amount={change} />}
        </div>
      </div>
      {metric === 'closing' ? (
        <BalanceBridge row={row} steps={steps} />
      ) : (
        <Share row={row} total={steps[1].value} metric={metric} />
      )}
      <button className="minimumRow" onClick={plan}>
        <span className="minimumIcon">
          <CalendarDays size={20} />
        </span>
        <span>
          <b>{row.minimum != null ? 'Minimum payment' : 'Payment due'}</b>
          <small>{due ? 'Due ' + due : 'Check the date on your PDF'}</small>
        </span>
        {row.minimum != null && <strong>{gbp(row.minimum)}</strong>}
        <ChevronRight size={18} />
        <span className="srPlan">Open My Plan</span>
      </button>
    </>
  );
}

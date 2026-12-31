import { useState } from 'react';
import { Input } from './arc/input/input';
import { gbp } from './plan';
import { labels, purchaseSchedule } from './report-data.mjs';

export function StatementNumbers({ data }) {
  const { metrics: m, conflicts, rates } = data;
  return (
    <div className="rows facts">
      {Object.entries(labels).map(([key, label]) => {
        const field = m[key];
        const conflict = conflicts.includes(
          { previousBalance: 'opening', paymentsReceived: 'payment' }[key] ?? key,
        );
        return (
          <div key={key}>
            <span>
              {label}
              {field?.derived && <small>Estimated from your credit limit and balance</small>}
            </span>
            {field?.page && <small>p. {field.page}</small>}
            <b>
              {field
                ? typeof field.value === 'string'
                  ? field.value
                  : gbp(field.value, true)
                : conflict
                  ? 'Conflicting figures'
                  : 'Not found'}
            </b>
          </div>
        );
      })}
      {rates.map((rate, i) => (
        <div key={i}>
          <span>{rate.label} rate</span>
          <small>p. {rate.page}</small>
          <b>
            {rate.value}% a year {rate.basis && '(' + rate.basis + ')'}
          </b>
        </div>
      ))}
      {!rates.length && <p className="hint">No annual rates identified.</p>}
      <p className="hint">
        Annual rates are percentages. Interest charged is the amount added this period. Check missing or
        conflicting figures against the PDF.
      </p>
    </div>
  );
}

export function CreditUsage({ metrics }) {
  const limit = metrics.creditLimit?.value,
    available = metrics.availableCredit?.value;
  if (!(limit > 0 && available >= 0 && available <= limit)) return null;
  const used = Math.round((limit - available) * 100) / 100;
  return (
    <section className="creditUsage">
      <h3>Credit limit usage</h3>
      <p>
        <b>{gbp(used, true)}</b> of {gbp(limit)} used ({((100 * used) / limit).toFixed(1)}%)
      </p>
      <meter aria-label="Credit used" max={limit} value={used} />
      <p>
        {gbp(available, true)} available {metrics.availableCredit.derived ? '(estimated)' : ''}
      </p>
    </section>
  );
}

export function Purchase({ data }) {
  const [amount, setAmount] = useState('1000');
  const purchases = data.rates.filter((r) => r.label === 'Purchases');
  if (purchases.length !== 1) return null;
  const rate = purchases[0];
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 && Number(amount) <= 1000000;
  const result = valid && purchaseSchedule(Number(amount), rate);
  return (
    <details className="purchase">
      <summary>What could a purchase cost over 12 months?</summary>
      <p>
        Using your {rate.value}% annual purchase rate from page {rate.page}, with no further spending or fees
        and monthly interest at a fixed rate. Your last payment may be smaller.
      </p>
      <div className="purchaseForm">
        <Input
          label="Purchase amount (£)"
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
          error={!valid ? 'Enter £0.01 to £1,000,000 with up to two decimal places.' : undefined}
        />
        {result && (
          <div aria-live="polite">
            <span>
              Regular payment <b>{gbp(result.payment, true)}</b>
            </span>
            <span>
              Interest <b>{gbp(result.interest, true)}</b>
            </span>
            <span>
              Total to repay <b>{gbp(result.total, true)}</b>
            </span>
          </div>
        )}
      </div>
      {result && (
        <div className="tableWrap">
          <table>
            <caption>Monthly breakdown</caption>
            <thead>
              <tr>
                <th>Month</th>
                <th>Payment</th>
                <th>Interest</th>
                <th>Balance left</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  <td>{gbp(r.paid, true)}</td>
                  <td>{gbp(r.interest, true)}</td>
                  <td>{gbp(r.remaining, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

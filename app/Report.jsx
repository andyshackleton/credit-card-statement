import { CreditUsage, Purchase, StatementNumbers } from './Details';
import { labels, exportData } from './report-data.mjs';
import { MobileNav } from './MobileNav';
import { gbp, Plan } from './plan';
import { example } from './sample.mjs';
import { Button } from './arc/button/button';
import { Accordion } from './arc/accordion/accordion';
import { ReceiptText, ChartSpline, Printer, FileCheck2, CalendarDays } from 'lucide-react';
function Explanation({ data }) {
  const change = data.balanceChange,
    p = data.payment?.value;
  if (change == null)
    return (
      <>We couldn’t verify the change in your balance. Check the opening and closing figures on your PDF.</>
    );
  if (p > 0 && change + p >= 0)
    return (
      <>
        You paid <b>{gbp(p)}</b>, while net spending and charges came to{' '}
        <b>{gbp(Math.round((change + p) * 100) / 100)}</b>. Your balance{' '}
        {change === 0 ? 'stayed the same' : (change > 0 ? 'went up by ' : 'fell by ') + gbp(Math.abs(change))}
        .
      </>
    );
  return (
    <>
      Your balance{' '}
      {change === 0
        ? 'stayed the same'
        : (change > 0 ? 'increased by ' : 'decreased by ') + gbp(Math.abs(change))}{' '}
      since the previous statement.
    </>
  );
}
function Figures({ data }) {
  const m = data.metrics;
  const rows =
    data.balanceBreakdown ||
    [
      ['previousBalance', 'Previous balance'],
      ['groupedCharges', 'Transactions, fees and charges'],
      ['interest', 'Interest charged'],
      ['fees', 'Fees charged'],
      ['paymentsReceived', 'Payments received'],
      ['balance', 'Statement balance'],
    ]
      .filter(([k]) => !m.groupedCharges || !['interest', 'fees'].includes(k))
      .map(([k, label]) => ({
        label,
        ...m[k],
        value: m[k] ? m[k].value * (k === 'paymentsReceived' ? -1 : 1) : null,
      }));
  const costs = m.interest && m.fees ? Math.round((m.interest.value + m.fees.value) * 100) / 100 : null;
  return (
    <div className="reportGrid">
      <div className="explain">
        <h2>Why your balance changed</h2>
        <p>
          <Explanation data={data} />
        </p>
        {!data.balanceBreakdown && (
          <p className="hint">
            We couldn’t reconcile a full breakdown. These are the figures we could check.
          </p>
        )}
        <div className="rows">
          {rows.map(({ label, page, value }, i) => (
            <div key={i}>
              <span>{label}</span>
              {page && <small>p. {page}</small>}
              <b>
                {value == null
                  ? 'Not found'
                  : (i && i < rows.length - 1 && value > 0 ? '+' : '') + gbp(value, true)}
              </b>
            </div>
          ))}
        </div>
        {costs !== null && (
          <p className="hint">
            Interest and fees this period totalled <b>{gbp(costs, true)}</b>.
          </p>
        )}
        {m.promoEnd && (
          <p className="hint">
            Promotion ends <b>{m.promoEnd.value}</b> (p. {m.promoEnd.page}).
          </p>
        )}
        <CreditUsage metrics={m} />
      </div>
      <div className="due">
        <div className="paper">
          <CalendarDays size={24} />
          <h2>Payment due</h2>
          <p>Minimum payment</p>
          <strong>{gbp(m.minimum?.value)}</strong>
          <p>{m.due ? 'Due by ' + m.due.value : 'Due date not found'}</p>
          <div className="rows">
            {[
              ['Interest', m.interest],
              ['Fees', m.fees],
              ...(m.estimatedInterest ? [['Next month’s estimated interest', m.estimatedInterest]] : []),
            ].map(([k, r]) => (
              <div key={k}>
                {k}
                <b>{gbp(r?.value, true)}</b>
              </div>
            ))}
          </div>
        </div>
        <Accordion
          className="details"
          defaultOpen={-1}
          items={[{ title: 'Rates and statement figures', content: <StatementNumbers data={data} /> }]}
        />
      </div>
    </div>
  );
}
import { Multi } from './Multi';
import { Download, FolderOpen, BookOpen, X, WalletCards } from 'lucide-react';
import { useRef, useState } from 'react';

function SaveReport({ data, dialogRef: ref }) {
  function download(type) {
    const dataString = exportData(data, data === example, type);
    const a = document.createElement('a');
    a.download = 'statement-' + (data === example ? 'sample' : 'summary') + '.' + type;
    a.href = URL.createObjectURL(
      new Blob([dataString], { type: type === 'json' ? 'application/json' : 'text/csv' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    ref.current.close();
  }
  return (
    <>
      <Button
        className="alt compact saveBtn"
        variant="secondary"
        aria-label="Save report"
        onClick={() => ref.current.showModal()}
      >
        <Download size={17} />
        Save
      </Button>
      <dialog
        ref={ref}
        aria-labelledby="saveTitle"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="modal">
          <Button
            iconOnly
            variant="ghost"
            className="close"
            aria-label="Close"
            onClick={() => ref.current.close()}
          >
            <X size={20} />
          </Button>
          <h2 id="saveTitle">Save your report</h2>
          <p>Print the current view or download the figures from the first statement.</p>
          <nav>
            <button
              onClick={() => {
                ref.current.close();
                window.print();
              }}
            >
              <Printer size={18} />
              Print or save as PDF
            </button>
            <button onClick={() => download('csv')}>
              <Download size={18} />
              Statement figures (CSV)
            </button>
            <button onClick={() => download('json')}>
              <Download size={18} />
              Statement data (JSON)
            </button>
          </nav>
        </div>
      </dialog>
    </>
  );
}
export default function Report({ data, page, navigate, choose, guides, initialExtra }) {
  const saveDialog = useRef(null);
  const [single, setSingle] = useState(null);
  const sample = data === example;
  const plan = page !== 'overview',
    multi = page === 'cards';
  const tabs = [
    ['overview', 'Statement', ReceiptText],
    ['repayments', 'Repayments', ChartSpline],
  ];
  return (
    <>
      <main id="main" className="wrap report" tabIndex={-1}>
        <div className="spread reportTop">
          <div>
            <div className="eyebrow">
              <FileCheck2 />
              {sample ? 'Sample report' : 'Your report'}
            </div>
            <h1>
              {multi
                ? 'Compare cards'
                : data.metrics.balance?.value < 0
                  ? gbp(-data.metrics.balance.value, true) + ' credit'
                  : gbp(data.metrics.balance?.value, true)}{' '}
              {!multi && <span>{data.metrics.balance ? 'statement balance' : '· check your PDF'}</span>}
            </h1>
            {!plan && data.metrics.statementDate && (
              <p className="statementDate">Statement dated {data.metrics.statementDate.value}</p>
            )}
            {!plan && (
              <p className="quickDue">
                {data.metrics.minimum && (
                  <>
                    Minimum payment <b>{gbp(data.metrics.minimum.value)}</b>{' '}
                  </>
                )}
                {data.metrics.due && (
                  <>
                    {data.metrics.minimum ? 'due by' : 'Payment due by'} <b>{data.metrics.due.value}</b>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="reportTools">
            {sample && (
              <Button className="cta compact own" onClick={choose}>
                <FolderOpen size={17} />
                {multi ? 'Choose first PDF' : 'Use my statement'}
              </Button>
            )}
            <SaveReport data={data} dialogRef={saveDialog} />
          </div>
        </div>
        <nav aria-label="Report sections" className="tabs">
          {tabs.map(([key, label, Icon], i) => (
            <button
              key={key}
              aria-current={!!i === plan ? 'page' : undefined}
              onClick={() => navigate(i && multi ? 'cards' : key)}
            >
              <Icon size={19} />
              {label}
            </button>
          ))}
        </nav>
        {data.conflicts.length > 0 && (
          <p className="conflict" role="alert">
            Check your statement. We found different values for{' '}
            {data.conflicts
              .map((key) =>
                (
                  ({ opening: 'previous balance', payment: 'payments received', rates: 'annual rates' })[
                    key
                  ] ||
                  labels[key] ||
                  key
                ).toLowerCase(),
              )
              .join(', ')}
            .
          </p>
        )}
        <div hidden={plan}>
          <Figures data={data} />
          <div className="actions">
            <Button className="cta" onClick={() => navigate('repayments')}>
              Compare repayments
            </Button>
            <button className="link inline" onClick={() => navigate('cards')}>
              <WalletCards size={18} />
              Compare multiple cards
            </button>
          </div>
          <Purchase data={data} />
        </div>
        <div hidden={!plan}>
          <div className="seg cardTabs">
            <button onClick={() => navigate('repayments')} aria-pressed={!multi}>
              One card
            </button>
            <button onClick={() => navigate('cards')} aria-pressed={multi}>
              Multiple cards
            </button>
          </div>
          <div hidden={multi}>
            <Plan data={data} onEstimate={setSingle} standalone initialExtra={initialExtra} />
          </div>
          <div hidden={!multi}>
            <Multi single={single} data={data} choose={choose} />
          </div>
        </div>
        <div className="reportFoot">
          <p className="notice">
            {sample
              ? 'These are example figures from fictional statements.'
              : 'Check the figures and dates against your PDF. Closing or refreshing clears this report.'}
          </p>
          <button className="link inline" onClick={guides}>
            <BookOpen size={18} />
            Guides &amp; tools
          </button>
        </div>
      </main>
      <MobileNav
        report
        current={plan ? 'repayments' : 'overview'}
        items={tabs.map(([key, label, Icon], i) => [
          label,
          Icon,
          () => navigate(i && multi ? 'cards' : key),
          key,
        ])}
        groups={[
          [
            'Statement',
            [
              ['Statement breakdown', ReceiptText, () => navigate('overview')],
              ['Save report', Download, () => saveDialog.current.showModal()],
              ...(sample ? [['Use my statement', FolderOpen, choose]] : []),
            ],
          ],
          [
            'Repayments',
            [
              ['One card', ChartSpline, () => navigate('repayments')],
              ['Multiple cards', WalletCards, () => navigate('cards')],
            ],
          ],
          ['Help', [['Guides & tools', BookOpen, guides]]],
        ]}
      />
    </>
  );
}

import { Movement } from './Movement';
import { StatementOverview } from './StatementOverview';
import { statementView } from './statement-view.mjs';
import { Purchase, StatementNumbers } from './Details';
import { PaymentAlerts } from './PaymentAlerts';
import { CardFacts } from './CardFacts';
import { statementFacts } from './card-facts.mjs';
import { labels, exportData } from './report-data.mjs';
import { MobileNav } from './MobileNav';
import { gbp, Plan } from './plan';
import { example } from './sample.mjs';
import { Button } from './arc/button/button';
import { Accordion } from './arc/accordion/accordion';
import { ReceiptText, ChartSpline, Printer, FileCheck2, CalendarDays, ChevronRight } from 'lucide-react';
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
function Figures({ data, single, plan }) {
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
    <div className={single ? 'accountPreview accountGrid statementGrid uploadedGrid' : 'reportGrid'}>
      {single && (
        <StatementOverview
          row={single}
          name={data === example ? 'Everyday' : 'Statement'}
          period={m.statementDate?.value || 'Date unavailable'}
          plan={plan}
        />
      )}
      <div className={single ? 'freeSecondary' : 'reportColumns'}>
        {single && <CardFacts facts={statementFacts(data)} />}
        <div className={single ? 'pane freeFigures' : 'explain'}>
          {single ? (
            <div className="spread">
              <h2>Statement breakdown</h2>
              <ReceiptText size={19} />
            </div>
          ) : (
            <>
              <h2>Why your balance changed</h2>
              <p>
                <Explanation data={data} />
              </p>
              {data.balanceBreakdown && data.balanceChange != null && data.payment?.value > 0 && (
                <Movement outgoing={data.balanceChange + data.payment.value} paid={data.payment.value} />
              )}
              {!data.balanceBreakdown && (
                <p className="hint">
                  We couldn’t reconcile a full breakdown. These are the figures we could check.
                </p>
              )}
            </>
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
          {single && m.estimatedInterest && (
            <p className="hint">
              Next month’s estimated interest is <b>{gbp(m.estimatedInterest.value, true)}</b>.
            </p>
          )}
          {!single && <CardFacts embedded facts={statementFacts(data)} />}
        </div>
        <div className="due">
          {single ? (
            <button className="singlePlanLink" onClick={plan}>
              <CalendarDays size={19} />
              <span>Compare monthly payments</span>
              <ChevronRight size={18} />
            </button>
          ) : (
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
          )}
          <Accordion
            className="details"
            defaultOpen={-1}
            items={[{ title: 'Rates and statement figures', content: <StatementNumbers data={data} /> }]}
          />
        </div>
      </div>
    </div>
  );
}
import { Multi } from './Multi';
import { HistoryPanel } from './HistoryPanel';
import { summarise } from './history.mjs';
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
          <p>Print this view or download the main statement figures. These exports are unencrypted.</p>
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
export default function Report({
  data: initialData,
  draft,
  onDraft,
  page,
  navigate,
  choose,
  guides,
  initialPlus,
  profile,
  cardId,
  sync,
  account,
  upgrade,
  explorePlus,
}) {
  const [data, setData] = useState(initialData);
  const stored = profile?.cards?.find((c) => c.id === cardId);
  const rows = stored?.rows ?? [];
  const saved = stored?.payment ?? null;
  const [syncError, fail] = useState(''),
    [saving, setSaving] = useState(false);
  async function persist(next, payment = saved) {
    if (!stored || saving) throw Error('Please wait and try again.');
    setSaving(true);
    fail('');
    try {
      await sync('edit', { card: cardId, rows: next, payment });
      if (payment !== saved) setRevision((n) => n + 1);
    } catch (e) {
      fail(e.message);
      throw e;
    } finally {
      setSaving(false);
    }
  }
  async function addCard(report, id) {
    const row = summarise(report);
    if (!row || !id) throw Error('Choose a statement with a clear date, balance and an available card.');
    await sync('add', { row, card: id });
  }
  const [plus, setPlus] = useState(initialPlus);

  const [revision, setRevision] = useState(0);
  function replace(report) {
    setSingle(null);
    setData(report);
  }
  function compareCards() {
    if (data !== example && !profile?.plus) {
      upgrade();
      return;
    }
    setPlus(true);
    navigate('cards');
  }
  const saveDialog = useRef(null);
  const [single, setSingle] = useState(null);
  const sample = data === example;
  const plan = page !== 'overview',
    multi = page === 'cards';
  const singleView = !plus ? statementView(data) : null;
  const tabs = [
    ['overview', 'My Progress', ReceiptText],
    ['repayments', 'My Plan', ChartSpline],
  ];
  return (
    <>
      <main id="main" className={singleView ? 'wrap report singleReport' : 'wrap report'} tabIndex={-1}>
        <div className="spread reportTop">
          {singleView ? (
            <div>
              <h1>
                My <em>{plan ? 'Plan' : 'Progress'}</em>
              </h1>
              <p className="statementSub">
                {plan
                  ? (sample ? 'Sample' : 'Statement') + ' · ' + gbp(singleView.closing) + ' balance'
                  : sample
                    ? 'Free · Sample statement'
                    : profile?.left + ' of 3 checks left this month'}
              </p>
            </div>
          ) : (
            <div>
              <div className="eyebrow">
                <FileCheck2 />
                {plus ? 'Statement Check Plus · Preview' : 'Statement Check Free'}
                {sample ? ' · Sample' : ''}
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
          )}
          <div className="reportTools">
            {sample && !singleView && (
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
        {!sample && !singleView && (
          <div className="cloudInfo">
            <span role="status">
              {syncError ||
                (saving
                  ? 'Saving changes…'
                  : profile?.plus
                    ? stored
                      ? (stored.name || 'Card ' + cardId) + ' · Monthly figures saved automatically'
                      : 'No history saved. Check the date and balance in your PDF.'
                    : profile?.left + ' of 3 checks left this month')}
            </span>
            <button className="link" onClick={account}>
              My account
            </button>
          </div>
        )}
        {!plan && plus && profile?.plus && (
          <PaymentAlerts
            cards={profile.cards}
            save={(settings) => sync('reminder', settings)}
            disabled={saving}
          />
        )}
        <div hidden={plan}>
          {plus && !sample && (
            <HistoryPanel
              data={data}
              replace={replace}
              rows={rows}
              update={persist}
              syncing={saving}
              saved={saved}
            />
          )}
        </div>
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
          <Figures data={data} single={singleView} plan={() => navigate('repayments')} />
          <div className="actions">
            {singleView ? (
              <Button className="cta compact" onClick={choose}>
                <FolderOpen size={17} />
                {sample ? 'Use my statement' : 'Choose another PDF'}
              </Button>
            ) : (
              <Button className="cta" onClick={() => navigate('repayments')}>
                Compare repayments
              </Button>
            )}
            <button className="link inline" onClick={compareCards}>
              <WalletCards size={18} />
              {plus ? 'Compare multiple cards' : 'Compare cards · Plus preview'}
            </button>
          </div>
          <Purchase data={data} />
        </div>
        <div hidden={!plan}>
          <div className="seg cardTabs">
            <button onClick={() => navigate('repayments')} aria-pressed={!multi}>
              One card
            </button>
            <button onClick={compareCards} aria-pressed={multi}>
              {plus ? 'Multiple cards' : 'Multiple · Plus'}
            </button>
          </div>
          <div hidden={multi} className={singleView ? 'pane singlePlan' : undefined}>
            <Plan
              key={(data.comparison?.textHash || 'sample') + revision}
              data={data}
              onEstimate={setSingle}
              draft={draft}
              onDraft={onDraft}
              standalone
              initialExtra={0}
              saved={saved}
            />
            {plus && !sample && rows.length > 0 && (
              <div className="plusInvite">
                <p>
                  <strong>
                    {saved != null
                      ? 'Saved scenario · ' + gbp(saved / 100) + '/month'
                      : 'Keep a payment scenario'}
                  </strong>{' '}
                  Save your chosen amount with this card for next month.
                </p>
                {saved != null && (
                  <button className="link" onClick={() => setRevision((n) => n + 1)}>
                    Load amount
                  </button>
                )}
                <Button
                  className="alt compact"
                  variant="secondary"
                  disabled={saving || !single || saved === Math.round(single.payment * 100)}
                  onClick={() => persist(rows, Math.round(single.payment * 100)).catch(() => {})}
                >
                  {single ? 'Save ' + gbp(single.payment) + '/month' : 'Save scenario'}
                </Button>
              </div>
            )}
          </div>
          <div hidden={!multi}>
            {(sample || profile?.plus) && (
              <Multi
                saveCard={addCard}
                available={profile?.cards ?? []}
                primaryCard={cardId}
                key={data.comparison?.textHash || 'sample'}
                single={single}
                data={data}
                choose={choose}
              />
            )}
          </div>
        </div>
        {!multi && (!plus || sample) && (
          <div className="plusInvite">
            <p>
              <strong>{sample ? 'Explore six sample months' : 'Compare this card month by month'}</strong>{' '}
              {sample
                ? 'See the same December figures in the Plus demo.'
                : 'Save monthly figures automatically and compare cards. No charge during the preview.'}
            </p>
            <Button className="alt compact" variant="secondary" onClick={sample ? explorePlus : upgrade}>
              {sample ? 'See Plus sample' : 'Try Plus'}
            </Button>
          </div>
        )}
        {singleView && !sample && profile && (
          <div className="cloudInfo">
            <span>
              Free · {profile.uploads} {profile.uploads === 1 ? 'upload' : 'uploads'} this month
            </span>
            <button className="link" onClick={account}>
              My account
            </button>
          </div>
        )}
        <div className="reportFoot">
          <p className="notice">
            {sample ? (
              'These are example figures from fictional statements.'
            ) : (
              <>
                Check figures against your PDF. Estimates are for comparison only. We don’t give personal
                financial advice.{' '}
                {plus
                  ? 'Closing or refreshing clears this report.'
                  : 'You can reopen this report in this tab without a code. Signing out, refreshing or closing the tab clears it.'}
              </>
            )}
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
            'My Progress',
            [
              ['Statement breakdown', ReceiptText, () => navigate('overview')],
              ['Save report', Download, () => saveDialog.current.showModal()],
              ...(sample ? [['Use my statement', FolderOpen, choose]] : []),
            ],
          ],
          [
            'My Plan',
            [
              ['One card', ChartSpline, () => navigate('repayments')],
              [plus ? 'Multiple cards' : 'Multiple cards · Plus preview', WalletCards, compareCards],
            ],
          ],
          [
            'Help',
            [
              ['Guides & tools', BookOpen, guides],
              ...(!sample ? [['My account', WalletCards, account]] : []),
            ],
          ],
        ]}
      />
    </>
  );
}

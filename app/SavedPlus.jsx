import { Trial } from './Trial';
import { DataLink, DataControls } from './DataControls';
import { useState, useRef } from 'react';
import {
  X,
  ChartSpline,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Check,
  WalletCards,
  Plus,
  FileText,
  UserRound,
  LockKeyhole,
  LogOut,
  Trash2,
  Home,
} from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { MobileNav } from './MobileNav';
import { PaymentAlerts } from './PaymentAlerts';
import { Trend, Popup, Brand } from './AccountUI';
import { savedStatementView } from './statement-view.mjs';
import { CardIcon, Change, MetricSelect, StatementSummary } from './StatementOverview';
import { CardFacts } from './CardFacts';
import { savedFacts } from './card-facts.mjs';
import { totals } from './records.mjs';
import { monthLabel, summarise } from './history.mjs';
import { dayLabel } from './reminders.mjs';
import { gbp } from './plan';
import { cardName, monthName, pounds, combinedPlan, forecast } from './saved-plan.mjs';
import { sampleToday } from './portfolio.mjs';
import { SavedPlan } from './SavedPlan';

const money = (n) => (n == null ? '—' : gbp(pounds(n)));
const count = (n, thing) => n + ' ' + thing + (n === 1 ? '' : 's');
const fields = { closing: 'balance', spent: 'spending', charges: 'interest' };
const labels = { closing: 'Closing balance', spent: 'Spending after refunds', charges: 'Interest charged' };
const tone = (card) => (card.id - 1) % 3;

function Breakdown({ row }) {
  return (
    <dl className="statementLines">
      {Object.entries({
        previousBalance: 'Opening balance',
        spending: 'Net spending',
        interest: 'Interest',
        fees: 'Fees',
        paymentsReceived: 'Payments received',
        balance: 'Closing balance',
        ...(row.minimum ? { minimum: 'Minimum payment' } : {}),
      }).map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{row[key] == null ? 'Unavailable' : money(row[key])}</dd>
        </div>
      ))}
      {row.dueDay && (
        <div>
          <dt>Payment due</dt>
          <dd>{dayLabel(row.dueDay)}</dd>
        </div>
      )}
    </dl>
  );
}

function Progress({ cards, id, focus, demo, open, close, popup, ledger, showPlan, choose, upload, details }) {
  const [selected, setSelected] = useState(upload ? { id, month: upload.month } : null),
    [metric, setMetric] = useState('closing');
  const panel = useRef(null);
  const card = cards.length === 1 ? cards[0] : cards.find((c) => c.id === id);
  const rows = card ? card.rows : totals(cards);
  const key = selected?.id === id ? selected.month : null;
  const pick = (month) => setSelected({ id, month });
  const row = rows.find((r) => r.month === key) ?? rows.at(-1);
  const statement = card && savedStatementView(row);
  const previous = rows.find((r) => r.month === row?.month - 1);
  const newest = Math.max(...cards.map((c) => c.rows.at(-1).month));
  const name = card ? cardName(card) : 'All cards';
  const end = Math.min(rows.length, Math.max(6, rows.indexOf(row) + 3));
  const series = rows.slice(Math.max(0, end - 6), end);
  const field = fields[metric];
  const plot =
    series.length > 1 &&
    series.every((r, i) => r[field] != null && (!i || r.month === series[i - 1].month + 1));
  const before = previous?.[field] ?? (metric === 'closing' ? row?.previousBalance : null);
  const plan = combinedPlan(
    (card ? [card] : cards)
      .filter((c) => c.rows.at(-1).balance > 0)
      .map((c) => forecast(c, c.payment, demo ? sampleToday : undefined)),
  );
  function select(next, month = null) {
    focus(next);
    setSelected({ id: next, month });
    setMetric('closing');
    close();
    if (window.matchMedia('(max-width: 990px)').matches)
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }));
  }
  return (
    <>
      <div className="accountGrid">
        <section ref={panel} className="pane overviewPane savedOverview">
          {statement ? (
            <div className="singleOverview">
              <div className="singleTop">
                {cards.length > 1 ? (
                  <button className="scope" onClick={() => open('filter')}>
                    <CardIcon id={tone(card)} />
                    {name}
                    <ChevronDown size={16} />
                  </button>
                ) : (
                  <span className="scope">
                    <CardIcon id={tone(card)} />
                    {name}
                  </span>
                )}
                <span>{monthName(row.month)}</span>
              </div>
              <MetricSelect {...{ metric, setMetric }} />
              <StatementSummary
                key={card.id + '-' + row.month}
                metric={metric}
                row={{ ...statement, due: row.dueDay != null ? dayLabel(row.dueDay) : null }}
                plan={showPlan}
              />
            </div>
          ) : (
            <div className="plotTop">
              {cards.length === 1 ? (
                <span className="scope">
                  <WalletCards size={21} />
                  {name}
                </span>
              ) : (
                <button className="scope" onClick={() => open('filter')}>
                  <WalletCards size={21} />
                  {name}
                  <ChevronDown size={17} />
                </button>
              )}
              <MetricSelect {...{ metric, setMetric }} />
            </div>
          )}
          {!demo && card && <MonthDetails {...{ card, row, upload, details, choose }} />}
          {card && row.month !== rows.at(-1).month && (
            <p className="dashboardNote">
              My Plan uses {monthName(rows.at(-1).month)}, the latest statement for this card.
            </p>
          )}
          {!card && rows.at(-1)?.month !== newest && (
            <p className="savedNote">
              Combined totals need every card for the same month. Still missing for {monthLabel(newest)} —{' '}
              {cards
                .filter((c) => c.rows.at(-1).month !== newest)
                .map(cardName)
                .join(', ')}
              .
            </p>
          )}
          {row ? (
            <>
              {statement ? (
                series.length > 1 && (
                  <div className="savedHistory">
                    <h2>{{ closing: 'Balance', spent: 'Spending', charges: 'Interest' }[metric]} history</h2>
                    <span>Choose a month</span>
                  </div>
                )
              ) : (
                <div className="chartAmount" aria-live="polite">
                  <p>
                    {monthName(row.month)} · {labels[metric]}
                  </p>
                  <strong>{money(row[field])}</strong>
                  <div>
                    {row[field] != null && before != null ? (
                      <>
                        <Change amount={pounds(row[field] - before)} />
                        <span>
                          {previous?.[field] != null
                            ? 'since ' + monthLabel(previous.month)
                            : 'since opening balance'}
                        </span>
                      </>
                    ) : (
                      <span>
                        {row[field] == null ? 'Unavailable for this month' : 'No previous month to compare'}
                      </span>
                    )}
                  </div>
                </div>
              )}
              {plot ? (
                <Trend
                  series={series.map((r) => ({ [metric]: pounds(r[field]) }))}
                  labels={series.map((r) => monthName(r.month))}
                  metric={metric}
                  selected={series.indexOf(row)}
                  select={(i) => pick(series[i].month)}
                />
              ) : series.length > 1 ? (
                <div className="savedMonths">
                  {series.map((r) => (
                    <button key={r.month} aria-pressed={row === r} onClick={() => pick(r.month)}>
                      {monthLabel(r.month)}
                      <b>{money(r[field])}</b>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="savedNote">Add another month to see your trend here.</p>
              )}
              {rows.length > 6 && (
                <div className="spread">
                  <button className="link" disabled={end <= 6} onClick={() => pick(rows[end - 7].month)}>
                    ← Earlier
                  </button>
                  <button
                    className="link"
                    disabled={end === rows.length}
                    onClick={() => pick(rows[end].month)}
                  >
                    Later →
                  </button>
                </div>
              )}
              <CardFacts
                embedded
                combined={!card}
                name={card && name}
                facts={{ ...savedFacts(row), period: monthLabel(row.month) }}
                previous={previous && savedFacts(previous)}
              />
            </>
          ) : (
            <>
              <h2>View a card to get started</h2>
              <p>Each card has its own history. Pick one to see its figures.</p>
            </>
          )}
        </section>
        <section className="pane cardList">
          <div className="spread">
            <h2>Your cards</h2>
            {cards.length > 1 && (
              <button className="link" onClick={() => select(0)}>
                All cards
              </button>
            )}
          </div>
          <p>Latest statements · Select a card to explore</p>
          {cards.map((c) => {
            const last = c.rows.at(-1);
            return (
              <button
                key={c.id}
                className="cardLine"
                aria-pressed={card === c}
                onClick={() => select(card === c ? 0 : c.id)}
              >
                <CardIcon id={tone(c)} />
                <span>
                  {cardName(c)}
                  <small>{monthLabel(last.month)}</small>
                </span>
                <span>
                  {money(last.balance)}
                  {last.previousBalance != null && (
                    <small>
                      <Change amount={pounds(last.balance - last.previousBalance)} />
                    </small>
                  )}
                </span>
              </button>
            );
          })}
          <button className="link browseLedger" onClick={ledger}>
            <FileText size={17} />
            View{' '}
            {count(
              cards.reduce((n, c) => n + c.rows.length, 0),
              'statement',
            )}
            <ArrowRight size={17} />
          </button>
          {card && (
            <button className="link browseLedger" onClick={() => choose(card.id)}>
              <Plus size={17} />
              {demo ? 'Add a month to ' : 'Add statements to '}
              {name}
            </button>
          )}
        </section>
      </div>
      <div className="accountGrid lowerGrid">
        {row && (
          <section className="pane">
            <div className="spread">
              <h2>{monthLabel(row.month)} at a glance</h2>
              <button className="link" onClick={() => open('detail')}>
                Breakdown
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="totals">
              {[
                ['Payments', row.paymentsReceived],
                ['Net spending', row.spending],
                ['Interest', row.interest],
              ].map(([label, n]) => (
                <div key={label}>
                  <p>{label}</p>
                  <strong>{money(n)}</strong>
                </div>
              ))}
            </div>
            <p className="summaryLine">
              {name} ·{' '}
              {row.dueDay
                ? (row.minimum ? money(row.minimum) + ' minimum due ' : 'Payment due ') + dayLabel(row.dueDay)
                : 'Closing balance ' + money(row.balance)}
            </p>
          </section>
        )}
        <section className="pane planShortcut">
          <div className="spread">
            <h2>My Plan</h2>
            <CalendarDays size={21} />
          </div>
          {plan ? (
            <>
              <p>
                {name} · {card ? monthLabel(card.rows.at(-1).month) : 'Saved payments'}
              </p>
              <strong>{monthName(plan.finish)}</strong>
              <p>Starting at {gbp(plan.payment)} a month.</p>
            </>
          ) : (
            <p>Explore monthly payments using the figures you’ve saved. No need to reopen your PDF.</p>
          )}
          <button className="link" onClick={showPlan}>
            Explore my plan
            <ArrowRight size={16} />
          </button>
        </section>
      </div>
      {popup === 'detail' && row && (
        <Popup title={monthName(row.month)} close={close}>
          <p>{name}</p>
          <Breakdown row={row} />
        </Popup>
      )}
      {popup === 'filter' && (
        <Popup title="Show progress for" close={close}>
          {cards.length > 1 && (
            <button className="dialogItem" onClick={() => select(0)}>
              <WalletCards />
              All cards{!card ? <Check /> : <ChevronRight />}
            </button>
          )}
          {cards.map((c) => (
            <button className="dialogItem" key={c.id} onClick={() => select(c.id)}>
              <CardIcon id={tone(c)} />
              {cardName(c)}
              {card === c ? <Check /> : <ChevronRight />}
            </button>
          ))}
        </Popup>
      )}
      {popup === 'ledger' && <Ledger {...{ cards, select, close }} />}
    </>
  );
}

function Ledger({ cards, select, close }) {
  const [limit, expand] = useState(24);
  const entries = cards.flatMap((c) => c.rows.map((r) => ({ c, r }))).sort((a, b) => b.r.month - a.r.month);
  return (
    <Popup title="All statements" close={close}>
      <p>Select a month to view the figures in My Progress.</p>
      <div className="ledger">
        {entries.slice(0, limit).map(({ c, r }, i) => (
          <div key={c.id + '-' + r.month}>
            {entries[i - 1]?.r.month !== r.month && <h3>{monthName(r.month)}</h3>}
            <button className="dialogItem" onClick={() => select(c.id, r.month)}>
              <CardIcon id={tone(c)} />
              {cardName(c)}
              <b>{money(r.balance)}</b>
              <ChevronRight size={16} />
            </button>
          </div>
        ))}
        {entries.length > limit && (
          <button className="link" onClick={() => expand(limit + 24)}>
            Show older statements
          </button>
        )}
      </div>
    </Popup>
  );
}
function Account({ data, profile, save, close, remove, back, busy, error }) {
  const { cards } = profile;
  const [names, setNames] = useState([profile.displayName || '', ...cards.map((c) => c.name || '')]);
  const [deleting, setDeleting] = useState(null),
    [pending, wait] = useState(false),
    [message, fail] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (pending || busy) return;
    wait(true);
    fail('');
    try {
      await save('names', {
        displayName: names[0].trim(),
        entries: cards.map((c, i) => ({ id: c.id, name: names[i + 1].trim() })),
      });
      close();
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Popup title="My account" close={close}>
      <p>Plus preview · No payment or subscription</p>
      {deleting ? (
        <div className="removeHistory">
          <p>Remove {cardName(deleting)}? This deletes its statement history, saved payment and reminders.</p>
          <button
            disabled={!!busy}
            className="dialogItem"
            onClick={async () => {
              if (await remove(deleting.id)) close();
            }}
          >
            <Trash2 size={18} />
            Remove card
          </button>
          <button className="dialogItem" disabled={!!busy} onClick={() => setDeleting(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <DataLink open={data} />
          <form className="editProfile" onSubmit={submit}>
            <p>
              Use nicknames only. Leave a field empty to use its default. Don’t enter card numbers or personal
              details.
            </p>
            {names.map((value, i) => (
              <div className="savedName" key={i}>
                <Input
                  label={i ? 'Card ' + cards[i - 1].id : 'Display name'}
                  maxLength={22}
                  value={value}
                  onChange={(e) => setNames(names.map((v, j) => (j === i ? e.target.value : v)))}
                />
                {!!i && (
                  <button
                    type="button"
                    aria-label={'Remove ' + cardName(cards[i - 1])}
                    disabled={pending}
                    onClick={() => setDeleting(cards[i - 1])}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            ))}
            {message && (
              <p className="error" role="alert">
                {message}
              </p>
            )}
            <Button className="cta compact" type="submit" disabled={pending || !!busy}>
              {pending ? 'Saving…' : 'Save names'}
            </Button>
          </form>
          <button className="dialogItem" onClick={back}>
            <Home size={18} />
            Back to home
          </button>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Popup>
  );
}

function PdfLink({ details }) {
  return (
    <button className="link pdfLink" onClick={details}>
      <FileText size={16} />
      View statement details
      <ChevronRight size={16} />
    </button>
  );
}

// A saved month can be inspected without keeping the PDF or mixing up
// another card's page references. My Plan always passes the latest month.
function MonthDetails({ card, row, upload, details, choose }) {
  const [expanded, setExpanded] = useState(false);
  if ((card.id === upload?.id && row.month === upload.month) || upload?.reports?.get(card.id)?.has(row.month))
    return <PdfLink details={() => details(row.month, card.id)} />;
  return (
    <>
      <PdfLink details={() => setExpanded(true)} />
      {expanded && (
        <Popup title={monthName(row.month)} close={() => setExpanded(false)}>
          <p>{cardName(card)} · Saved figures</p>
          <Breakdown row={row} />
          <p className="dashboardNote">
            Your PDF stays on your device. Choose this statement again for page references, downloads and
            extra tools.
          </p>
          <Button
            className="cta compact"
            onClick={() => {
              setExpanded(false);
              choose(card.id);
            }}
          >
            Choose original PDF
          </Button>
        </Popup>
      )}
    </>
  );
}

export function Member({
  initialCard,
  recent,
  dismiss,
  report,
  details,
  profile,
  save,
  logout,
  remove,
  choose,
  busy,
  error,
  back,
  manageData,
  initialView,
  privacy,
  demo = false,
}) {
  const { cards, displayName } = profile;
  const [id, focus] = useState(initialCard || 0);
  const upload =
    (report && initialCard) || recent
      ? { id: initialCard, month: report ? summarise(report)?.month : null, reports: recent?.reports }
      : null;
  const planCard = cards.length === 1 ? cards[0] : cards.find((c) => c.id === id);
  const selectedCard = cards.length > 1 ? planCard : null;
  const [view, setView] = useState(initialView || 'progress'),
    [popup, open] = useState('');
  const total = cards.reduce((sum, c) => sum + c.rows.length, 0);
  const close = () => open(''),
    add = () => choose(null),
    account = () => open('account');
  function show(page) {
    setView(page);
    close();
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.getElementById('main')?.focus({ preventScroll: true });
    });
  }
  const ledger = () => {
    show('progress');
    open('ledger');
  };
  const showPlan = () => show('plan');
  const tabs = [
    ['My Progress', ChartSpline, () => show('progress'), 'progress'],
    ['My Plan', CalendarDays, showPlan, 'plan'],
  ];
  return (
    <>
      <header className="wrap appHead">
        <Brand exit={back} />
        <nav aria-label="Plus sections">
          {tabs.map(([name, Icon, action, id]) => (
            <button key={id} aria-current={view === id ? 'page' : undefined} onClick={action}>
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <button className="accountMenu" onClick={account} aria-label="My account">
          <span>{demo ? 'Plus example' : 'Plus preview'}</span>
          <b>{displayName ? displayName[0].toUpperCase() : <UserRound size={19} />}</b>
          <ChevronDown size={15} />
        </button>
      </header>
      <main id="main" className="wrap workspace memberSpace" tabIndex={-1}>
        <div className={'welcome ' + (view === 'plan' ? 'planWelcome' : 'progressWelcome')}>
          <div>
            <h1>
              {view === 'plan' ? (
                'My Plan'
              ) : displayName ? (
                <>
                  Welcome back, <em>{displayName}.</em>
                </>
              ) : (
                'My Progress'
              )}
            </h1>
            <p>
              {!total
                ? 'Your Plus preview is ready.'
                : view === 'plan'
                  ? 'Compare payment amounts, interest and finish dates.'
                  : count(cards.length, 'card') +
                    ' · ' +
                    count(total, demo ? 'sample statement' : 'saved statement')}
            </p>
          </div>
          <Button className="cta compact" disabled={!!busy} onClick={add}>
            <Plus size={18} />
            {demo ? 'Add statement' : 'Add statements'}
          </Button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {recent?.message && (
          <div className="importReceipt" role="status">
            <Check size={18} />
            {recent.message}
            <button aria-label="Dismiss import confirmation" onClick={dismiss}>
              <X size={17} />
            </button>
          </div>
        )}
        {report && (!upload || report.conflicts.length > 0) && (
          <section className="pane partialStatement" role="alert">
            <p>
              {!upload
                ? 'We couldn’t save this PDF. Check the statement date and balance. The dashboard only includes saved statements.'
                : 'We found conflicting figures in the last PDF. Check them against your statement.'}
            </p>
            <PdfLink details={details} />
          </section>
        )}
        {!total ? (
          <section className="pane savedEmpty">
            <WalletCards size={38} />
            <h2>Add your first card</h2>
            <p>
              Select PDFs from one or more cards. We’ll group them for you to check. Your PDFs stay on this
              device. We save the figures encrypted so you can come back to them.
            </p>
            <Button className="cta compact" onClick={add}>
              {demo ? 'Reset example' : 'Choose PDFs'}
            </Button>
          </section>
        ) : (
          <>
            <div hidden={view !== 'progress'}>
              <PaymentAlerts
                demo={demo}
                cards={cards}
                save={(values) => save('reminder', values)}
                disabled={!!busy}
              />
              <Progress
                {...{ cards, id, focus, demo, open, close, popup, ledger, showPlan, choose, upload, details }}
              />
            </div>
            <div hidden={view !== 'plan'}>
              <SavedPlan
                selectedCard={selectedCard}
                showAll={() => focus(0)}
                demo={demo}
                key={JSON.stringify(cards.map((c) => [c.id, c.rows.at(-1).month, c.rows.at(-1).balance]))}
                profile={profile}
                save={save}
                busy={busy}
              />
              {!demo && profile.privateTrial && view === 'plan' && (
                <Trial key={profile.version} profile={profile} />
              )}
              {!demo && planCard && (
                <MonthDetails card={planCard} row={planCard.rows.at(-1)} {...{ upload, details, choose }} />
              )}
            </div>
          </>
        )}
        <div className="demoFoot">
          <span>
            <LockKeyhole size={15} />
            {demo
              ? 'Fictional figures · Changes reset on exit'
              : 'Encrypted history · PDFs stay on your device'}
          </span>
          <button onClick={account}>Manage account</button>
          {privacy && <button onClick={privacy}>Privacy</button>}
          <button disabled={!!busy} onClick={logout}>
            {demo ? 'Exit example' : 'Sign out'}
          </button>
        </div>
      </main>
      <MobileNav
        current={view}
        items={[...tabs, ['Add', Plus, add, 'add'], ['Account', UserRound, account, 'account']]}
        groups={[
          [
            'Your cards',
            [
              ...(total ? [['All statements', FileText, ledger]] : []),
              [demo ? 'Add statement' : 'Add statements', Plus, add],
              ['My account', UserRound, account],
            ],
          ],
          [
            'Account',
            [
              ...(privacy ? [['Privacy', LockKeyhole, privacy]] : []),
              ['Back to home', Home, back],
              [demo ? 'Exit example' : 'Sign out', LogOut, logout],
            ],
          ],
        ]}
      />
      {popup === 'data' && <DataControls {...{ profile, manageData, demo, close }} exit={back} />}
      {popup === 'account' && (
        <Account data={() => open('data')} {...{ profile, save, close, remove, back, busy, error }} />
      )}
    </>
  );
}

import { freeStatement } from './free-statement.mjs';
import { DataLink, DataControls } from './DataControls';
import { Trend, Popup, Brand } from './AccountUI';
import { useState, useRef } from 'react';
import {
  BookOpen,
  Home,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChartSpline,
  CalendarDays,
  Plus,
  FileText,
  WalletCards,
  LockKeyhole,
  Check,
  Mail,
  UserRound,
  X,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import { PaymentAlerts } from './PaymentAlerts';
import { dayNumber } from './reminders.mjs';
import { CardFacts } from './CardFacts';
import { CardIcon, Change, MetricSelect, StatementOverview } from './StatementOverview';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { MobileNav } from './MobileNav';
import { Chart, gbp } from './plan';
import {
  months,
  label,
  cards,
  combined,
  names,
  simulate,
  defaultPlan,
  allowance,
  sampleFacts,
  sampleAccount,
  availableMonth,
  useCheck,
} from './portfolio.mjs';

const date = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const money = (n) => gbp(Math.round(n * 100) / 100);
const sum = (list) => list.reduce((a, b) => a + Number(b), 0);
function StatementRows({ row }) {
  return (
    <dl className="statementLines">
      {[
        ['Opening balance', money(row.opening)],
        ['Spending after refunds', '+' + gbp(row.spent, true)],
        ['Interest', '+' + gbp(row.charges, true)],
        ...(row.fees > 0 ? [[row.otherCharges ? 'Other charges' : 'Fees', '+' + gbp(row.fees, true)]] : []),
        ['Payments', '−' + money(row.paid)],
        ['Closing balance', money(row.closing)],
      ].map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Due({ row }) {
  return (
    <p className="dueLine">
      <CalendarDays size={17} />
      Minimum of {money(row.minimum)} due {date(row.due)}
    </p>
  );
}
function Progress({ focus, setFocus, month, setMonth, aliases, imported, open, showPlan, plan }) {
  const [metric, setMetric] = useState('closing');
  const overview = useRef(null);
  const complete = availableMonth(imported, -1);
  const end = availableMonth(imported, focus);
  const index = Math.min(month, end);
  const series = Array.from({ length: end + 1 }, (_, i) => (focus < 0 ? combined(i) : cards[focus][i]));
  const row = series[index],
    prev = series[index - 1];
  const amount = metric === 'closing' ? row.closing - row.opening : prev ? row[metric] - prev[metric] : null;
  const cardView = focus !== -1;
  const currentPlan = simulate(
    cards.map((c) => c[complete]),
    plan.amounts,
    complete,
  );
  function changeCard(id) {
    setFocus(id);
    setMonth(availableMonth(imported, id, index));
    // The card selector sits below the results on small screens.
    if (window.matchMedia('(max-width: 990px)').matches) {
      requestAnimationFrame(() =>
        overview.current?.querySelector('.cardFacts')?.scrollIntoView({ block: 'center' }),
      );
    }
  }
  return (
    <>
      {imported.length > 0 && imported.length < 3 && (
        <div className="pending">
          <span>
            January · {imported.length} of 3 added. Combined figures stay in December until all three arrive.
          </span>
          <button className="link" onClick={() => open('add')}>
            Add next statement <ArrowRight size={15} />
          </button>
        </div>
      )}
      <div className="accountGrid">
        <section className="pane overviewPane" ref={overview}>
          <div className="plotTop">
            <button className="scope" onClick={() => open('filter')}>
              <WalletCards size={18} />
              {cardView ? aliases[focus] : 'All cards'}
              <ChevronDown size={16} />
            </button>
            <MetricSelect {...{ metric, setMetric }} />
          </div>
          <div aria-live="polite" className="chartAmount">
            <p>
              {label(index)} ·{' '}
              {metric === 'closing'
                ? 'Closing balance'
                : metric === 'spent'
                  ? 'Spending after refunds'
                  : 'Interest charged'}
            </p>
            <strong>{money(row[metric])}</strong>
            <div>
              {amount != null ? (
                <>
                  <Change amount={amount} />
                  <span>{prev ? 'since ' + months[index - 1] : 'since the start of July'}</span>
                </>
              ) : (
                <span>First statement in this history</span>
              )}
            </div>
          </div>
          <Trend
            labels={series.map((_, i) => label(i))}
            series={series}
            metric={metric}
            selected={index}
            select={setMonth}
          />
          <CardFacts
            embedded
            facts={sampleFacts(focus, index)}
            name={cardView ? aliases[focus] : undefined}
            combined={!cardView}
            previous={index > 0 ? sampleFacts(focus, index - 1) : null}
          />
        </section>
        <section className="pane cardList">
          <div className="spread">
            <h2>Your cards</h2>
            <button className="link" onClick={() => changeCard(-1)}>
              All cards
            </button>
          </div>
          <p>{label(index)} · Select a card to explore</p>
          {aliases.map((name, i) => {
            const r = cards[i][index];
            const available = index < 6 || imported.includes(i);
            return (
              <button
                className="cardLine"
                key={i}
                aria-pressed={focus === i}
                onClick={() => (available ? changeCard(focus === i ? -1 : i) : open('add'))}
              >
                <CardIcon id={i} />
                <span>
                  {name}
                  <small>
                    {available
                      ? index === 5 && imported.includes(i)
                        ? 'January added'
                        : r.rate + '% purchase rate'
                      : 'Awaiting statement'}
                  </small>
                </span>
                <span>
                  {available ? (
                    <>
                      {money(r.closing)}
                      <small>
                        <Change amount={r.closing - r.opening} />
                      </small>
                    </>
                  ) : (
                    'Add'
                  )}
                </span>
              </button>
            );
          })}
          <button className="link browseLedger" onClick={() => open('list')}>
            <FileText size={17} />
            View all {18 + imported.length} statements
            <ArrowRight size={17} />
          </button>
        </section>
      </div>
      <div className="accountGrid lowerGrid">
        <section className="pane">
          <div className="spread">
            <h2>{months[index]} at a glance</h2>
            <button className="link" onClick={() => open('detail')}>
              Breakdown <ChevronRight size={16} />
            </button>
          </div>
          <div className="totals">
            {[
              ['Payments', row.paid],
              ['Net spending', row.spent],
              ['Interest', row.charges],
            ].map(([title, n]) => (
              <div key={title}>
                <p>{title}</p>
                <strong>{money(n)}</strong>
              </div>
            ))}
          </div>
          {cardView ? (
            <Due row={row} />
          ) : (
            <p className="summaryLine">
              {index === 5 ? (
                <>
                  {aliases[0]} rose by £250. The other two balances fell by £500 combined, bringing your total
                  down by £250.
                </>
              ) : (
                <>
                  Across all cards, the balance is {money(Math.abs(row.closing - combined(0).opening))} lower
                  than at the start of July.
                </>
              )}
            </p>
          )}
        </section>
        <section className="pane planShortcut">
          <div className="spread">
            <h2>My Plan</h2>
            <CalendarDays size={21} />
          </div>
          <p>All cards · {months[complete]} balances</p>
          <strong>{currentPlan.finish}</strong>
          <p>Estimated finish at {money(sum(plan.amounts))} a month initially.</p>
          <button className="link" onClick={showPlan}>
            Explore my plan <ArrowRight size={16} />
          </button>
        </section>
      </div>
    </>
  );
}

function Scenario({ plan, changePlan, aliases, complete }) {
  const [draft, edit] = useState(plan.amounts.map(String)),
    [target, setTarget] = useState(plan.target),
    [notice, setNotice] = useState('');
  const rows = cards.map((c) => c[complete]);
  const amounts = draft.map(Number);
  const valid = draft.map(
    (v, i) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= rows[i].minimum && Number(v) <= rows[i].closing,
  );
  const base = simulate(rows, plan.amounts, complete);
  const result = valid.every(Boolean) && simulate(rows, amounts, complete);
  const changed = amounts.some((n, i) => n !== plan.amounts[i]) || target !== plan.target;
  const [year, m] = target.split('-').map(Number);
  const diff = result ? result.finishIndex - (year * 12 + m - 1) : 0;
  const cadence = sum(amounts);
  return (
    <div className="accountGrid planGrid">
      <section className="pane scenarioControls">
        <h2>Monthly payments</h2>
        <p>Enter an amount for each card to compare it with your saved example.</p>
        {rows.map((r, i) => (
          <div className="scenarioRow" key={i}>
            <CardIcon id={i} />
            <label htmlFor={'pay' + i}>
              {aliases[i]}
              <small>
                {money(r.closing)} · {r.rate}% a year
              </small>
            </label>
            <div>
              <span>£</span>
              <Input
                inputMode="decimal"
                id={'pay' + i}
                value={draft[i]}
                aria-invalid={!valid[i]}
                onChange={(e) => {
                  edit(draft.map((v, j) => (j === i ? e.target.value : v)));
                  setNotice('');
                }}
              />
            </div>
            {!valid[i] && (
              <p role="alert">
                Enter {gbp(r.minimum)} to {gbp(r.closing)} with up to two decimal places.
              </p>
            )}
          </div>
        ))}
        <div className="spread paySum">
          <span>Starting monthly total</span>
          <strong>{result ? money(cadence) : '—'}</strong>
        </div>
        <label className="spread goalLabel">
          My target
          <select
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setNotice('');
            }}
          >
            {Array.from({ length: 24 }, (_, i) => {
              const d = new Date(2027, i, 1);
              return (
                <option key={i} value={d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')}>
                  {d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
                </option>
              );
            })}
          </select>
        </label>
      </section>
      <section className="pane forecastPanel">
        <p>Estimated finish · All three cards</p>
        {result ? (
          <>
            <div aria-live="polite">
              <strong>{result.finish}</strong>
              <p>
                {diff === 0
                  ? 'Matches your target'
                  : Math.abs(diff) +
                    ' month' +
                    (Math.abs(diff) === 1 ? '' : 's') +
                    (diff > 0 ? ' after' : ' before') +
                    ' your target'}{' '}
                · {gbp(result.interest, true)} interest
              </p>
            </div>
            <Chart
              a={base}
              b={result}
              base={sum(plan.amounts)}
              pay={cadence}
              compare={amounts.some((n, i) => n !== plan.amounts[i])}
              scenario
            />
            <p>
              {changed
                ? 'Saved example finishes in ' +
                  base.finish +
                  ' with ' +
                  gbp(base.interest, true) +
                  ' interest.'
                : 'This is your saved example.'}
            </p>
            <div className="scenarioActions">
              <Button
                className="cta compact"
                disabled={!changed}
                onClick={() => {
                  changePlan({ amounts, target });
                  setNotice('Saved for this preview.');
                }}
              >
                Save scenario
              </Button>
              <button
                className="link"
                disabled={!changed}
                onClick={() => {
                  edit(plan.amounts.map(String));
                  setTarget(plan.target);
                  setNotice('');
                }}
              >
                Undo edits
              </button>
            </div>
          </>
        ) : (
          <p>Check the amounts to see the estimate.</p>
        )}
        <p role="status">{notice}</p>
      </section>
      <p className="explainPlan">
        Starting with {label(complete)} balances, payments begin the following month. Each amount stays fixed
        until that card clears, then stops. The estimate assumes fixed annual rates, monthly interest and no
        new purchases or fees. Actual payments and interest can vary.
      </p>
    </div>
  );
}

function EditProfile({ aliases, who, apply }) {
  const [draft, setDraft] = useState([who, ...aliases]);
  const valid =
    draft.every((value) => value.trim()) &&
    new Set(draft.slice(1).map((s) => s.trim().toLowerCase())).size === 3;
  return (
    <form
      className="editProfile"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) apply(draft.map((s) => s.trim()));
      }}
    >
      <p>Use nicknames only. These changes last until you leave the demo.</p>
      {['Display name', 'First card', 'Second card', 'Third card'].map((label, i) => (
        <Input
          key={i}
          label={label}
          maxLength={20}
          value={draft[i]}
          onChange={(e) => setDraft(draft.map((v, j) => (i === j ? e.target.value : v)))}
        />
      ))}
      {!valid && <p>Enter a name and three different card nicknames.</p>}
      <Button type="submit" className="cta compact" disabled={!valid}>
        Save names
      </Button>
    </form>
  );
}
function PlusDashboard({ model, setModel, exit, goFree, startPlan, signOut }) {
  const { aliases, who, imported, plan } = model;
  const complete = availableMonth(imported, -1);
  const [view, setView] = useState(startPlan ? 'plan' : 'progress');
  const [month, setMonth] = useState(complete),
    [focus, setFocus] = useState(-1);
  const [popup, open] = useState(''),
    [pending, pick] = useState(0),
    [status, notify] = useState('');
  function close() {
    open('');
  }
  function update(changes) {
    setModel((prev) => ({ ...prev, ...changes }));
  }
  function show(next) {
    close();
    setView(next);
    notify('');
    window.scrollTo(0, 0);
  }
  function selectCard(i, m) {
    setFocus(i);
    setMonth(m);
    show('progress');
  }
  const selectMonth = (i) => {
    setMonth(i);
    notify('');
  };
  const add = () => open('add'),
    account = () => open('account');
  const progress = () => show('progress'),
    forecast = () => show('plan');
  const tabs = [
    ['My Progress', ChartSpline, progress, 'progress'],
    ['My Plan', CalendarDays, forecast, 'plan'],
  ];
  const current = focus < 0 ? combined(month) : cards[focus][month];
  const alertCards = cards.map((series, i) => {
    const latest = series[availableMonth(imported, i)];
    return {
      id: i + 1,
      name: aliases[i],
      ...model.alerts?.[i + 1],
      rows: [{ balance: latest.closing, dueDay: dayNumber(latest.due) }],
    };
  });
  const detailName = focus < 0 ? 'All cards' : aliases[focus];
  function confirm() {
    if (imported.includes(pending)) return;
    const next = [...imported, pending];
    update({ imported: next });
    selectCard(next.length === 3 ? -1 : pending, 6);
    notify(
      aliases[pending] +
        ' added for January.' +
        (next.length === 3 ? ' All three balances are now up to date.' : ''),
    );
  }
  return (
    <>
      <header className="wrap appHead">
        <Brand exit={exit} />
        <nav aria-label="Plus sections">
          {tabs.map(([name, Icon, action, id]) => (
            <button key={name} aria-current={view === id ? 'page' : undefined} onClick={action}>
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <button className="accountMenu" onClick={account} aria-label="My account">
          <span>Plus preview</span>
          <b>{who.slice(0, 1).toUpperCase()}</b>
          <ChevronDown size={15} />
        </button>
      </header>
      <main className="wrap workspace">
        <div className="welcome">
          <div>
            <h1>
              {view === 'progress' ? (
                <>
                  Welcome back, <em>{who}.</em>
                </>
              ) : (
                'My Plan'
              )}
            </h1>
            <p>
              {view === 'progress'
                ? '3 cards · ' +
                  (18 + imported.length) +
                  ' sample statements · ' +
                  (imported.length ? 'Jul 2026 – Jan 2027' : 'Jul – Dec 2026')
                : 'Compare the effects of different payments across all three cards.'}
            </p>
          </div>
          <Button className="cta compact" onClick={imported.length === 3 ? () => open('list') : add}>
            {imported.length === 3 ? <FileText size={18} /> : <Plus size={18} />}
            {imported.length === 3 ? 'All statements' : 'Add statement'}
          </Button>
        </div>
        {view === 'progress' && (
          <PaymentAlerts
            cards={alertCards}
            demo
            save={({ card, days, emailAlert, dueAlert }) =>
              update({ alerts: { ...model.alerts, [card]: { alertDays: days, emailAlert, dueAlert } } })
            }
          />
        )}
        {status && (
          <p role="status" className="accountNotice">
            <Check size={17} />
            {status}
          </p>
        )}
        {view === 'progress' ? (
          <Progress
            {...{ focus, setFocus, month, aliases, imported, open, plan }}
            setMonth={selectMonth}
            showPlan={forecast}
          />
        ) : (
          <>
            {imported.length > 0 && imported.length < 3 && (
              <p className="pending">
                January is incomplete. This comparison uses December’s balances for all three cards.
              </p>
            )}
            <Scenario {...{ aliases, plan, complete }} changePlan={(plan) => update({ plan })} />
          </>
        )}
        <div className="demoFoot">
          <span>
            <LockKeyhole size={15} />
            Fictional data · Changes reset on refresh
          </span>
          <button onClick={goFree}>Try Free</button>
          <button onClick={exit}>Exit preview</button>
        </div>
      </main>
      <MobileNav
        current={view}
        items={[...tabs, ['Add', Plus, add, 'add'], ['Account', UserRound, account, 'account']]}
        groups={[
          [
            'Your cards',
            [
              ['All statements', FileText, () => open('list')],
              ['Add statement', Plus, add],
              ['My account', UserRound, account],
            ],
          ],
          [
            'Preview',
            [
              ['Try Free', WalletCards, goFree],
              ['Exit preview', LogOut, exit],
            ],
          ],
        ]}
      />
      {popup === 'filter' && (
        <Popup title="Show progress for" close={close}>
          {['All cards', ...aliases].map((name, i) => (
            <button
              key={i}
              className="dialogItem"
              onClick={() => selectCard(i - 1, availableMonth(imported, i - 1, month))}
            >
              {i === 0 ? <WalletCards /> : <CardIcon id={i - 1} />}
              {name}
              {i - 1 === focus ? <Check /> : <ChevronRight />}
            </button>
          ))}
        </Popup>
      )}
      {popup === 'detail' && (
        <Popup title={label(month)} close={close}>
          <p>{detailName}</p>
          <StatementRows row={current} />
          {focus >= 0 ? (
            <Due row={current} />
          ) : (
            aliases.map((name, i) => (
              <button
                className="dialogItem"
                key={i}
                onClick={() => {
                  setFocus(i);
                  open('single');
                }}
              >
                <CardIcon id={i} />
                {name}
                <b>{money(cards[i][month].closing)}</b>
                <ChevronRight size={16} />
              </button>
            ))
          )}
        </Popup>
      )}
      {popup === 'single' && (
        <Popup title={detailName} close={close}>
          <p>{label(month)}</p>
          <StatementRows row={current} />
          <Due row={current} />
          <button
            className="link"
            onClick={() => {
              setFocus(-1);
              open('detail');
            }}
          >
            Back to all cards
          </button>
        </Popup>
      )}
      {popup === 'list' && (
        <Popup title="Your statements" close={close}>
          <p>Select a statement to see its figures.</p>
          <div className="ledger">
            {months
              .map((name, m) => [m, name])
              .reverse()
              .map(([m, name]) =>
                m === 6 && !imported.length ? null : (
                  <section key={name}>
                    <h3>{label(m)}</h3>
                    {aliases.map((alias, i) =>
                      m === 6 && !imported.includes(i) ? null : (
                        <button
                          className="dialogItem"
                          key={i}
                          onClick={() => {
                            selectMonth(m);
                            setFocus(i);
                            setView('progress');
                            open('detail');
                          }}
                        >
                          <CardIcon id={i} />
                          {alias}
                          <b>{money(cards[i][m].closing)}</b>
                          <ChevronRight size={16} />
                        </button>
                      ),
                    )}
                  </section>
                ),
              )}
          </div>
        </Popup>
      )}
      {popup === 'add' && (
        <Popup title="Add a statement" close={close}>
          <p>
            {imported.length === 3
              ? 'All three January samples have been added.'
              : 'Choose a card to try its January 2027 statement. This demo uses fictional figures only.'}
          </p>
          {aliases.map((name, i) => (
            <button
              key={i}
              className="dialogItem"
              disabled={imported.includes(i)}
              onClick={() => {
                pick(i);
                open('review');
              }}
            >
              <CardIcon id={i} />
              {name}
              {imported.includes(i) ? <span>Added ✓</span> : <ChevronRight size={18} />}
            </button>
          ))}
        </Popup>
      )}
      {popup === 'review' && (
        <Popup title="Check the figures" close={close}>
          <p>{aliases[pending]} · January 2027 sample</p>
          <StatementRows row={cards[pending][6]} />
          <Due row={cards[pending][6]} />
          <p>Confirm to update My Progress and My Plan in this demo.</p>
          <div className="scenarioActions">
            <Button className="cta compact" onClick={confirm}>
              Confirm statement
            </Button>
            <button className="link" onClick={add}>
              Change card
            </button>
          </div>
        </Popup>
      )}
      {popup === 'data' && <DataControls demo close={close} exit={exit} profile={sampleAccount(model)} />}
      {popup === 'account' && (
        <Popup title={who} close={close}>
          <p>
            Statement Check Plus · {model.billing} preview
            <br />
            Fictional account · No payments or cloud storage
          </p>
          <DataLink open={() => open('data')} />
          <button className="dialogItem" onClick={() => open('edit')}>
            <UserRound size={18} />
            Edit profile and card names
            <ChevronRight size={17} />
          </button>
          <button className="dialogItem" onClick={() => open('list')}>
            <FileText size={18} />
            Your statements
            <ChevronRight size={17} />
          </button>
          <button
            className="dialogItem"
            onClick={() => {
              setModel(initial);
              selectCard(-1, 5);
            }}
          >
            <RotateCcw size={18} />
            Reset fictional data
          </button>
          <button className="dialogItem" onClick={signOut}>
            <LogOut size={18} />
            Sign out of demo
          </button>
          <button className="dialogItem" onClick={exit}>
            Back to website
            <ArrowRight size={17} />
          </button>
        </Popup>
      )}
      {popup === 'edit' && (
        <Popup title="Edit names" close={close}>
          <EditProfile
            who={who}
            aliases={aliases}
            apply={([who, ...aliases]) => {
              update({ who, aliases });
              close();
            }}
          />
        </Popup>
      )}
    </>
  );
}

const initial = { aliases: names, who: 'Andy', imported: [], plan: defaultPlan, billing: 'Monthly' };

function DemoCode({ code, confirm }) {
  const [pin, set] = useState('');
  const [wrong, fail] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (pin === code) confirm();
        else fail(true);
      }}
    >
      <div className="demoMail">
        <span>Example inbox · andy@example.com</span>
        <b>
          {code.slice(0, 4)} {code.slice(4)}
        </b>
        <button
          type="button"
          className="link"
          onClick={() => {
            set(code);
            fail(false);
          }}
        >
          Fill example code
        </button>
      </div>
      <Input
        label="8-digit code"
        inputMode="numeric"
        required
        pattern="[0-9]{8}"
        value={pin}
        onChange={(e) => {
          set(e.target.value.replace(/\D/g, '').slice(0, 8));
          fail(false);
        }}
      />
      {wrong && <p role="alert">Use the example code above.</p>}
      <Button className="cta compact demoConfirm" type="submit">
        Check statement <ArrowRight size={16} />
      </Button>
    </form>
  );
}
export function FreeDashboard({
  initialView,
  report,
  details,
  draft,
  onDraft,
  closeReport,
  manageData,
  demoUploads,
  recordUpload,
  resume,
  clearReport,
  privacy,
  profile,
  choose,
  used = [],
  setUsed,
  upgrade,
  exit,
  guides,
  logout,
  busy,
  error,
}) {
  const demo = !profile;
  const checked = report ? freeStatement(report) : null;
  const real = !!checked;

  function ask(code) {
    if (code === (active ?? closed)) return review(code);
    pick(Math.floor(code / months.length));
    period(code % months.length);
    open('code');
  }
  const [card, pick] = useState(0),
    [month, period] = useState(5),
    [popup, open] = useState(null);
  const [active, select] = useState(demo ? used.at(-1) : undefined);
  const [closed, setClosed] = useState(null);
  function closeStatement() {
    if (real) return closeReport();
    setClosed(active);
    select(undefined);
    jump('progress');
  }
  const [view, show] = useState(initialView || 'progress');
  const [exampleAmount, changeExample] = useState(
    String(active == null ? 350 : cards[Math.floor(active / months.length)][active % months.length].paid),
  );
  const amount = real ? (draft ?? checked.start) : exampleAmount;
  const payment = real ? onDraft : changeExample;
  const left = demo ? allowance - used.length : profile.left;
  const current = active ?? closed ?? 5;
  const c = Math.floor(current / months.length);
  const m = current % months.length;
  const row = real ? checked.row : cards[c][m];
  const periodName = real ? checked.period : label(m);
  const cardName = real ? 'Statement' : names[c];
  const noReport = !demo && !real && active == null;
  const sample = !real && active == null;
  const reset = demo ? '1 January 2027' : profile.reset;
  function jump(to) {
    show(to);
    window.scrollTo(0, 0);
  }
  function review(code) {
    const index = Math.floor(code / months.length),
      selected = code % months.length;
    select(code);
    if (code !== (active ?? closed)) payment(String(cards[index][selected].paid));
    setClosed(null);
    open(null);
    jump('progress');
  }
  const next = useCheck(used, card, month);
  function add() {
    if (!demo) return choose();
    pick(active == null && closed == null ? 0 : (c + 1) % cards.length);
    period(m);
    open('pick');
  }
  const compare = () => {
    if (!real && active == null && resume) return resume('repayments');
    if (active == null && closed != null) select(closed);
    jump('plan');
  };
  const progress = () => (!real && resume ? resume() : jump('progress'));
  const menu = () => open('menu');
  const tabs = [
    ['My Progress', ChartSpline, progress, 'progress'],
    ['My Plan', CalendarDays, compare, 'plan'],
  ];
  const base = real ? checked.estimate(row.paid) : simulate([row], [row.paid], m);
  const valid =
    /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) >= row.minimum && Number(amount) <= row.closing;
  const estimate = valid && (real ? checked.estimate(amount) : simulate([row], [Number(amount)], m));
  const reopenPDF = !demo && !resume && profile.uploads > 0 && closed == null;
  const retained = !!resume || closed != null;
  const canReopen = retained || reopenPDF;
  function discard() {
    if (resume) clearReport();
    else {
      setClosed(null);
      payment('350');
    }
  }

  const title = demo ? 'Free preview' : 'Free';
  const action = demo
    ? left
      ? 'Choose sample'
      : 'Reopen sample'
    : resume
      ? 'Choose another PDF'
      : left
        ? 'Choose a PDF'
        : 'Reopen a PDF';
  const offer = demo ? 'Explore Plus' : 'Try Plus';
  const allowanceInfo = (
    <div className="freeMeter">
      <span className="checkMeter" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <i key={i} className={i < left ? 'available' : ''} />
        ))}
      </span>
      <strong>{left} of 3 checks left this month</strong>
      <span>
        {demo ? demoUploads : profile.uploads}{' '}
        {(demo ? demoUploads : profile.uploads) === 1 ? 'upload' : 'uploads'} · Repeats are free · Resets{' '}
        {reset}
      </span>
    </div>
  );
  const accountOptions = [
    ...(real ? [['View statement details', FileText, details]] : []),
    ['Your data', FileText, () => open('data')],
    ['Guides & tools', BookOpen, guides],
    ...(demo || profile.canEnable ? [[offer, WalletCards, upgrade]] : []),
    [demo ? 'Exit preview' : 'Home', Home, exit],
    ...(!demo
      ? [
          ['Privacy', LockKeyhole, privacy],
          ['Sign out', LogOut, logout],
        ]
      : []),
  ];
  return (
    <>
      <header className="wrap appHead">
        <Brand exit={exit} />
        <nav aria-label="Free sections">
          {tabs.map(([name, Icon, act, id]) => (
            <button key={name} aria-current={view === id ? 'page' : undefined} onClick={act}>
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <button className="accountMenu" onClick={menu} aria-label="My account">
          <span>{title}</span>
          <b>
            <UserRound size={18} />
          </b>
          <ChevronDown size={15} />
        </button>
      </header>
      <main
        id="main"
        className={'wrap workspace freeDashboard' + (!sample || view === 'plan' ? ' showingStatement' : '')}
        tabIndex={-1}
      >
        <div className="welcome">
          <div>
            <h1>
              {view === 'plan' ? (
                <>
                  My <em>Plan</em>
                </>
              ) : sample ? (
                <>
                  Check your <em>statement.</em>
                </>
              ) : (
                <>
                  My <em>Progress</em>
                </>
              )}
            </h1>
            {sample && view === 'progress' ? (
              <p>
                {canReopen
                  ? 'Reopen a statement or check another one.'
                  : demo
                    ? 'Try a fictional statement to see how Free works.'
                    : 'Choose a statement to see what changed and try different payments.'}
              </p>
            ) : (
              <p className="statementSub">
                {view === 'plan'
                  ? noReport
                    ? 'Check a statement to explore payments.'
                    : cardName + ' · ' + periodName
                  : real
                    ? 'Free · ' + left + ' of 3 checks left'
                    : demo
                      ? 'Sample · ' + left + ' of 3 left'
                      : 'Free · Example figures'}
              </p>
            )}
          </div>
          {!(reopenPDF && sample && !left && view === 'progress') && (
            <Button className="cta compact" disabled={!!busy} onClick={add}>
              <FileText size={18} />
              {action}
            </Button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {sample && view === 'progress' && canReopen && (
          <section className="pane reopenCheck">
            <div>
              <h2>
                {resume
                  ? 'Your last statement'
                  : reopenPDF
                    ? 'Already checked a PDF?'
                    : names[Math.floor(closed / months.length)] + ' · ' + label(closed % months.length)}
              </h2>
              <p>
                {retained
                  ? 'Reopen in this tab without another code or using a monthly check.'
                  : 'Choose the same PDF again and enter a fresh email code. Repeats this month are free. We don’t keep your PDF.'}
              </p>
            </div>
            <Button
              className="cta compact"
              disabled={!!busy}
              onClick={resume ? () => resume() : reopenPDF ? add : () => review(closed)}
            >
              <RotateCcw size={17} />{' '}
              {resume && busy ? busy : reopenPDF ? 'Reopen a PDF' : 'Reopen statement'}
            </Button>
            {retained && (
              <button className="link clearReport" disabled={!!busy} onClick={discard}>
                <X size={16} />
                Clear from this tab
              </button>
            )}
          </section>
        )}
        {sample && view === 'progress' && allowanceInfo}
        {noReport && view === 'plan' ? (
          <section className="pane savedEmpty">
            <CalendarDays size={32} />
            <h2>Explore your monthly payments</h2>
            <p>
              Choose your statement to see how changing the payment could affect the finish date and interest.
            </p>
            <Button className="cta compact" onClick={add}>
              {action}
            </Button>
            <button
              className="link"
              onClick={() => {
                review(5);
                jump('plan');
              }}
            >
              Try a sample plan
            </button>
          </section>
        ) : sample && view === 'progress' ? (
          retained ? null : (
            <div className="accountGrid freeStart">
              <section className="pane">
                <div className="starterArt" aria-hidden="true">
                  <CardIcon id={0} />
                  <span>
                    <FileText size={22} /> <i />
                    <i />
                    <i />
                  </span>
                </div>
                <h2>Where did my payment go?</h2>
                <p>
                  See how spending, refunds and interest affected your balance. Check the minimum payment and
                  when it’s due.
                </p>
                <button className="link" onClick={demo ? add : () => review(5)}>
                  {demo ? 'Choose an example' : 'See a sample statement'}
                  <ArrowRight size={16} />
                </button>
              </section>
              <section className="pane planShortcut">
                <div className="starterArt" aria-hidden="true">
                  <svg viewBox="0 0 158 78" fill="none" width="152">
                    <path d="M3 10H155M3 38H155M3 66H155" stroke="#ddcde7" strokeDasharray="3 3" />
                    <path d="M5 12Q81 27 152 66" stroke="#b990ce" strokeWidth="3" strokeLinecap="round" />
                    <path d="M5 12Q60 28 92 66" stroke="#743692" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="92" cy="66" r="5" fill="#743692" />
                    <circle cx="152" cy="66" r="5" fill="#b990ce" />
                  </svg>
                </div>
                <h2>When could I pay it off?</h2>
                <p>
                  Explore monthly payments and see how the estimated finish date and total interest change.
                </p>
                <button
                  className="link"
                  onClick={
                    demo
                      ? compare
                      : () => {
                          review(5);
                          jump('plan');
                        }
                  }
                >
                  Try a sample plan <ArrowRight size={16} />
                </button>
              </section>
            </div>
          )
        ) : (
          <>
            {view === 'progress' ? (
              <div className="accountGrid statementGrid">
                {real && !checked.movement ? (
                  <section className="pane partialStatement">
                    <h2>{periodName}</h2>
                    <p>Closing balance</p>
                    <strong>{row.closing == null ? 'Unavailable' : money(row.closing)}</strong>
                    <p>
                      {report.conflicts.length
                        ? 'Some figures conflict. Check them against your original PDF.'
                        : 'There isn’t enough information for a full breakdown. Check the figures we found.'}
                    </p>
                    <button className="link" onClick={details}>
                      View statement details <ChevronRight size={16} />
                    </button>
                  </section>
                ) : (
                  <StatementOverview
                    key={active}
                    row={row}
                    name={cardName}
                    card={c}
                    period={periodName}
                    plan={compare}
                  />
                )}
                <div className="freeSecondary">
                  <CardFacts facts={real ? checked.facts : sampleFacts(c, m)} />
                  {(!real || checked.movement) && (
                    <section className="pane freeFigures">
                      <div className="spread">
                        <h2>Statement breakdown</h2>
                        <FileText size={19} />
                      </div>
                      <StatementRows row={row} />
                      {real && (
                        <button className="link pdfLink" onClick={details}>
                          View statement details <ChevronRight size={16} />
                        </button>
                      )}
                    </section>
                  )}
                  <section className="pane planShortcut freeNext">
                    <div>
                      <h2>My Plan</h2>
                      {base ? (
                        <>
                          <p>
                            At {money(row.paid)} a month, the estimated finish is <b>{base.finish}</b>.
                          </p>
                          <small>At {row.rate}% annual interest, with no new spending or fees.</small>
                        </>
                      ) : (
                        <p>{checked?.unavailable || 'Enter a monthly payment to explore a finish date.'}</p>
                      )}
                    </div>
                    <Button className="alt compact" variant="secondary" onClick={compare}>
                      Compare payments <ArrowRight size={17} />
                    </Button>
                  </section>
                </div>
              </div>
            ) : checked?.unavailable ? (
              <section className="pane savedEmpty">
                <h2>Repayment comparison unavailable</h2>
                <p>{checked.unavailable}</p>
                <button className="link" onClick={details}>
                  View statement details <ChevronRight size={16} />
                </button>
              </section>
            ) : (
              <div className="accountGrid planGrid freeScenario">
                <section className="pane">
                  <h2>What if I paid more or less?</h2>
                  <p>
                    {real ? 'Statement' : 'Sample'} balance of {money(row.closing)} at {row.rate}% a year.
                  </p>
                  <Input
                    label="Monthly payment (£)"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => payment(e.target.value)}
                  />
                  <input
                    aria-label="Adjust monthly payment"
                    style={{
                      '--pc':
                        (valid
                          ? ((Number(amount) - row.minimum) / Math.max(1, row.closing - row.minimum)) * 100
                          : 0) + '%',
                    }}
                    type="range"
                    min={row.minimum}
                    max={row.closing}
                    step="0.01"
                    value={valid ? Number(amount) : row.minimum}
                    onChange={(e) => payment(e.target.value)}
                  />
                  <div className="spread">
                    <span>{money(row.minimum)}</span>
                    <span>{money(row.closing)}</span>
                  </div>
                  {base && (
                    <button className="link" onClick={() => payment(String(row.paid))}>
                      <RotateCcw size={16} />
                      Reset to {money(row.paid)}
                    </button>
                  )}
                  <p className="finePrint">
                    This assumes fixed monthly payments and no new spending or fees.{' '}
                    {real
                      ? base
                        ? 'The starting amount is your last payment. Change it to explore other amounts.'
                        : 'Choose a monthly payment to see an estimate.'
                      : 'This example isn’t saved.'}
                  </p>
                </section>
                <section className="pane forecastPanel">
                  <div aria-live="polite">
                    {estimate ? (
                      <>
                        <p>Estimated finish</p>
                        <strong>{estimate.finish}</strong>
                        <p>
                          {estimate.months} {estimate.months === 1 ? 'month' : 'months'} ·{' '}
                          {gbp(estimate.interest, true)} estimated interest
                        </p>
                      </>
                    ) : (
                      <p>
                        {valid ? (
                          'That amount doesn’t clear the balance within the estimate period.'
                        ) : (
                          <>
                            Enter between {money(row.minimum)} and {money(row.closing)}.
                          </>
                        )}
                      </p>
                    )}
                  </div>
                  {estimate && (
                    <Chart
                      a={base || estimate}
                      b={estimate}
                      base={base ? row.paid : Number(amount)}
                      pay={Number(amount)}
                    />
                  )}
                </section>
              </div>
            )}
            {real && (
              <p className="dashboardNote">
                Check the figures against your PDF. Estimates are for comparison only. Changes stay in this
                tab.
              </p>
            )}
            <div className="statementUsage">
              {allowanceInfo}
              {real && view === 'plan' && !checked.unavailable && (
                <button className="link" onClick={details}>
                  <FileText size={16} />
                  View statement details
                </button>
              )}
              {!sample && (
                <button className="link" onClick={closeStatement}>
                  <X size={16} />
                  Close statement
                </button>
              )}
            </div>
          </>
        )}
        <div className="freeFoot">
          <span>
            <LockKeyhole size={16} />
            {demo ? 'Fictional data only' : 'PDFs stay on your device'}
          </span>
          <button className="link" onClick={guides}>
            Guides &amp; tools
          </button>
          {(demo || profile.canEnable) && (
            <button className="link" onClick={upgrade}>
              {demo ? 'Track multiple cards with Plus' : 'Try Plus'} <ArrowRight size={16} />
            </button>
          )}
          {privacy && (
            <button className="link" onClick={privacy}>
              Privacy
            </button>
          )}
          <button className="link" disabled={!!busy} onClick={demo ? exit : logout}>
            {demo ? 'Exit preview' : 'Sign out'}
          </button>
        </div>
      </main>
      <MobileNav
        report
        current={view}
        items={[...tabs, ['Check', Plus, add, 'check'], ['Account', UserRound, menu, 'account']]}
        groups={[
          [title, [...tabs, [action, FileText, add]]],
          ['More', accountOptions],
        ]}
      />
      {popup === 'data' && (
        <DataControls
          {...{ demo, manageData, exit }}
          close={() => open(null)}
          profile={profile || { uploads: demoUploads, left }}
        />
      )}
      {popup === 'menu' && (
        <Popup title={title} close={() => open(null)}>
          <p>
            {demo
              ? 'This example uses fictional cards and resets on refresh.'
              : 'A new code is sent for each upload. Closing or refreshing this page ends your visit.'}
          </p>
          {accountOptions.map(([name, Icon, act]) => (
            <button
              key={name}
              className="dialogItem"
              onClick={() => {
                open(null);
                act();
              }}
            >
              <Icon size={18} />
              {name}
              <ChevronRight size={16} />
            </button>
          ))}
        </Popup>
      )}
      {demo && popup === 'code' && (
        <Popup title="Check your email" close={() => open(null)}>
          <p>
            {names[card]} · {label(month)}.{' '}
            {next === used
              ? 'Reopening this statement won’t use another check.'
              : 'This statement will use one check.'}
          </p>
          <DemoCode
            code={String(48265931 + demoUploads * 157)}
            confirm={() => {
              setUsed(next);
              recordUpload((n) => n + 1);
              review(card * months.length + month);
            }}
          />
        </Popup>
      )}
      {demo && popup === 'pick' && (
        <Popup title="Choose a sample" close={() => open(null)}>
          <p>
            You can resume a sample still open in this tab without a code. New uploads need a code. Repeats
            are free.
          </p>
          <div className="freePicks">
            <label>
              Card
              <select value={card} onChange={(e) => pick(Number(e.target.value))}>
                {names.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Statement
              <select value={month} onChange={(e) => period(Number(e.target.value))}>
                {months.slice(0, 6).map((n, i) => (
                  <option key={n} value={i}>
                    {label(i)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {next && left > 0 ? (
            <Button className="cta compact" onClick={() => ask(card * months.length + month)}>
              {next === used ? 'Reopen sample' : 'Check sample statement'}
              <ArrowRight size={17} />
            </Button>
          ) : (
            <p className="accountNotice" role="status">
              All three checks used. Reopen a checked sample below.
            </p>
          )}
          {used.length > 0 && (
            <>
              <h3>Reopen for free</h3>
              {used.map((code) => (
                <button className="dialogItem" key={code} onClick={() => ask(code)}>
                  <CardIcon id={Math.floor(code / months.length)} />
                  {names[Math.floor(code / months.length)]} · {label(code % months.length)}
                  <ChevronRight size={15} />
                </button>
              ))}
            </>
          )}
        </Popup>
      )}
    </>
  );
}
export default function Portfolio({ entry, exit, guides }) {
  const [stage, setStage] = useState(
      entry === 'free-account' ? 'free' : ['free-return', 'start'].includes(entry) ? 'join' : 'plus',
    ),
    [model, setModel] = useState(initial),
    [used, setUsed] = useState(entry === 'free-account' ? [5] : []),
    [demoUploads, recordUpload] = useState(entry === 'free-account' ? 1 : 0),
    [returning, setReturning] = useState(false);
  const priorFree = entry === 'free-return' && !returning;
  function move(to) {
    setStage(to);
    window.scrollTo(0, 0);
  }
  function free() {
    setReturning(false);
    move('free');
  }
  function signOut() {
    setReturning(true);
    move('join');
  }
  const [annual, setAnnual] = useState(false);
  return (
    <div className="accountPreview">
      {stage === 'free' ? (
        <FreeDashboard
          {...{ demoUploads, recordUpload }}
          {...{ used, setUsed, exit, guides }}
          upgrade={() => move('upgrade')}
        />
      ) : stage === 'plus' ? (
        <PlusDashboard
          {...{ model, setModel, exit, goFree: free, signOut }}
          startPlan={entry === 'plus-plan'}
        />
      ) : (
        <>
          <header className="wrap appHead">
            <Brand exit={exit} />
            <button className="link" onClick={exit}>
              Exit preview <X size={17} />
            </button>
          </header>
          <main className="authPreview wrap">
            {stage === 'upgrade' ? (
              <>
                <div className="eyebrow">
                  <WalletCards />
                  Plus preview
                </div>
                <h1>
                  See all your cards <em>together.</em>
                </h1>
                <p>
                  Compare changes across months and keep a payment scenario for your next visit. This
                  walkthrough opens a fictional Plus account. Your Free reports stay separate.
                </p>
                <div className="billing" role="group" aria-label="Proposed billing">
                  {['Monthly', 'Yearly'].map((title, i) => (
                    <button key={title} aria-pressed={annual === !!i} onClick={() => setAnnual(!!i)}>
                      {title}
                      <strong>{i ? '£24.99' : '£2.99'}</strong>
                    </button>
                  ))}
                </div>
                <Button
                  className="cta"
                  onClick={() => {
                    setModel((prev) => ({ ...prev, billing: annual ? 'Yearly' : 'Monthly' }));
                    move('plus');
                  }}
                >
                  Preview {annual ? 'yearly' : 'monthly'} Plus <ArrowRight size={17} />
                </Button>
                <p>Proposed pricing only. No payment will be taken.</p>
                <button className="link" onClick={() => move('free')}>
                  Stay on Free
                </button>
              </>
            ) : (
              <>
                <div className="eyebrow">
                  <Mail />
                  Email sign-in preview
                </div>
                <h1>
                  {stage === 'mail'
                    ? 'Check your email'
                    : returning
                      ? 'Sign in to Plus'
                      : 'Check your statement'}
                </h1>
                {stage === 'mail' && priorFree ? (
                  <>
                    <p>This email has already been verified. Enter the code for your December statement.</p>
                    <DemoCode
                      code="48265931"
                      confirm={() => {
                        setUsed([5]);
                        recordUpload(1);
                        move('free');
                      }}
                    />
                  </>
                ) : (
                  <>
                    <p>
                      {stage === 'mail'
                        ? returning
                          ? 'Use your example sign-in code to return to Plus.'
                          : 'Open your one-time verification link. Your selected PDF stays in the original tab.'
                        : returning
                          ? 'Enter your email to access your saved figures.'
                          : 'December sample PDF selected. New users receive a verification link. Verified users receive a fresh code for each Free upload.'}
                    </p>
                    <div className="demoMail">
                      <span>{stage === 'mail' ? 'Example inbox' : 'Example email'}</span>
                      <b>andy@example.com</b>
                      {stage === 'mail' && returning && <p>Your example Plus code is 4826 5931.</p>}
                    </div>
                    <Button
                      className="cta"
                      onClick={() => {
                        if (stage !== 'mail') move('mail');
                        else if (returning) move('plus');
                        else {
                          setUsed([5]);
                          recordUpload(1);
                          move('free');
                        }
                      }}
                    >
                      {stage === 'mail'
                        ? returning
                          ? 'Sign in to Plus'
                          : 'Verify my email'
                        : 'Continue with email'}
                      <ArrowRight size={17} />
                    </Button>
                  </>
                )}
                <p className="finePrint">
                  No email is sent. No account is created. This walkthrough resets on refresh.
                </p>
                <button className="link" onClick={() => move('plus')}>
                  Skip to signed-in Plus <ArrowRight size={16} />
                </button>
              </>
            )}
          </main>
        </>
      )}
    </div>
  );
}

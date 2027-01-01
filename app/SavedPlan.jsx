import { ResultsNote } from './ResultsNote';
import { useState, useRef, useEffect } from 'react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { CardIcon } from './StatementOverview';
import { Chart, gbp } from './plan';
import { monthLabel } from './history.mjs';
import { cardName, combinedPlan, forecast, monthName, paymentError, pounds, toPence } from './saved-plan.mjs';
import { sampleToday } from './portfolio.mjs';
import { todayUK } from './reminders.mjs';

function initial(cards) {
  return Object.fromEntries(cards.map((c) => [c.id, String(pounds(c.payment) ?? '')]));
}
function Checks({ row, assumption, change }) {
  return (
    <div className="savedChecks">
      <p>
        {row.rateCheck
          ? 'Some details weren’t saved. Check them against your statement.'
          : 'This statement was saved before the latest rate checks. Reopen the PDF for this card or check the rate on your statement.'}{' '}
        Your confirmation only applies during this visit.
      </p>
      {row.purchaseRate == null && (
        <Input
          label="Annual purchase rate (%)"
          inputMode="decimal"
          value={assumption.rate || ''}
          onChange={(e) => change({ rate: e.target.value })}
        />
      )}
      {!row.minimum && (
        <Input
          label="Statement minimum (£)"
          inputMode="decimal"
          value={assumption.minimum || ''}
          onChange={(e) => change({ minimum: e.target.value })}
        />
      )}
      <label>
        <input
          type="checkbox"
          checked={!!assumption.single}
          onChange={(e) => change({ single: e.target.checked })}
        />
        One standard rate applies to this balance, with no promotional rates.
      </label>
    </div>
  );
}
function comparison(result, base) {
  const months = result.months - base.months,
    interest = Math.round((result.interest - base.interest) * 100);
  return (
    (months === 0
      ? 'Same finish date'
      : Math.abs(months) +
        ' month' +
        (Math.abs(months) === 1 ? '' : 's') +
        (months > 0 ? ' later' : ' earlier')) +
    ' · ' +
    (interest === 0
      ? 'same interest'
      : gbp(Math.abs(interest) / 100, true) + (interest > 0 ? ' more' : ' less') + ' interest') +
    ' than your saved scenario.'
  );
}

const savedValues = (profile) =>
  JSON.stringify([profile.target, profile.cards.map((c) => [c.id, c.payment])]);

export function SavedPlan({ profile, save, busy, demo, selectedCard, showAll }) {
  const panel = useRef(null);
  const { cards } = profile;
  const eligible = cards.filter((c) => c.rows.at(-1).balance > 0);
  const active = selectedCard ? eligible.filter((c) => c.id === selectedCard.id) : eligible;
  const [draft, edit] = useState(() => initial(eligible)),
    [target, setTarget] = useState(profile.target ?? ''),
    [checks, confirm] = useState({});
  const [saving, wait] = useState(false),
    [message, notify] = useState(''),
    [error, fail] = useState('');
  const [baseline, track] = useState(() => savedValues(profile));
  useEffect(() => {
    notify('');
    fail('');
  }, [selectedCard?.id]);
  const today = demo ? sampleToday : todayUK();
  const newest = Math.max(...active.map((c) => c.rows.at(-1).month));
  const changed =
    active.some((c) => toPence(draft[c.id]) !== c.payment) ||
    (!selectedCard && (target || null) !== (profile.target ?? null));
  const valid = active.every((c) => !paymentError(c.rows.at(-1), toPence(draft[c.id])));
  const saved = combinedPlan(active.map((c) => forecast(c, c.payment, today, checks[c.id])));
  const estimates = active.map((c) => forecast(c, toPence(draft[c.id]), today, checks[c.id]));
  const result = combinedPlan(estimates);
  const compare = !!saved && active.some((c) => c.payment !== toPence(draft[c.id]));
  const diff = target && result ? result.finish - target : 0;
  function reset() {
    if (selectedCard && baseline === savedValues(profile)) {
      edit({ ...draft, ...initial(active) });
      confirm({ ...checks, [selectedCard.id]: {} });
    } else {
      edit(initial(eligible));
      setTarget(profile.target ?? '');
      confirm({});
    }
    track(savedValues(profile));
    notify('');
    fail('');
  }
  function change() {
    notify('');
    fail('');
  }
  async function submit() {
    if (busy || saving || !valid) return;
    if (baseline !== savedValues(profile))
      return fail('Your saved plan changed. Choose Undo edits to load the latest amounts.');
    wait(true);
    fail('');
    try {
      const next = await save('plan', {
        target: selectedCard ? (profile.target ?? null) : target || null,
        entries: cards.map((c) => ({
          id: c.id,
          payment: active.includes(c) ? toPence(draft[c.id]) : c.payment,
        })),
      });
      track(savedValues(next));
      notify(demo ? 'Scenario saved for this example only.' : 'Scenario saved to your Plus account.');
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const allCards = selectedCard && (
    <button className="link" disabled={saving} onClick={showAll}>
      All cards
    </button>
  );
  if (!active.length)
    return (
      <section className="pane savedEmpty">
        <h2>No balances to repay</h2>
        <p>
          {selectedCard
            ? cardName(selectedCard) + ' has no positive balance on its latest statement.'
            : 'My Plan uses the latest statement on each card. There’s no positive balance to model right now.'}
        </p>
        {allCards}
      </section>
    );
  return (
    <div className="accountGrid planGrid">
      <button
        className="mobileEstimate"
        onClick={() => {
          panel.current?.focus({ preventScroll: true });
          panel.current?.scrollIntoView({ block: 'start' });
        }}
      >
        <span>{result ? 'Estimated finish' : 'My estimate'}</span>
        <strong>{result ? monthName(result.finish) : 'View details'} →</strong>
      </button>
      <section className="pane scenarioControls">
        <div className="spread">
          <h2>{selectedCard ? 'Monthly payment' : 'Monthly payments'}</h2>
          {allCards}
        </div>
        <p>
          {selectedCard
            ? 'Changes apply to ' + cardName(selectedCard) + ' only.'
            : 'Try a monthly amount for each card.'}
        </p>
        {active.map((c, i) => {
          const row = c.rows.at(-1),
            check = checks[c.id] || {},
            estimate = estimates[i];
          const invalid = draft[c.id] && paymentError(row, toPence(draft[c.id]));
          const last = row.paymentsReceived;
          return (
            <div key={c.id}>
              <div className="scenarioRow">
                <CardIcon id={(c.id - 1) % 3} />
                <label htmlFor={'pay' + c.id}>
                  {cardName(c)}
                  <small>
                    {gbp(pounds(row.balance))} ·{' '}
                    {row.purchaseRate == null ? 'Rate missing' : row.purchaseRate / 10000 + '% a year'}
                  </small>
                  <small>
                    {monthLabel(row.month)}
                    {row.minimum ? ' · Min ' + gbp(pounds(row.minimum)) : ''}
                  </small>
                  <small>
                    {c.payment
                      ? 'Saved ' + gbp(pounds(c.payment))
                      : row.paymentsReceived > 0
                        ? 'Last paid ' + gbp(pounds(row.paymentsReceived))
                        : 'No payment saved'}
                  </small>
                </label>
                <div>
                  <span>£</span>
                  <Input
                    id={'pay' + c.id}
                    inputMode="decimal"
                    disabled={saving}
                    value={draft[c.id] ?? ''}
                    aria-invalid={!!invalid}
                    onChange={(e) => {
                      change();
                      edit({ ...draft, [c.id]: e.target.value });
                    }}
                  />
                </div>
                {last > 0 && !paymentError(row, last) && (
                  <button
                    className="link useLast"
                    disabled={saving}
                    onClick={() => {
                      change();
                      edit({ ...draft, [c.id]: String(pounds(last)) });
                    }}
                  >
                    Use last payment {gbp(pounds(last))}
                  </button>
                )}
                {invalid && <p role="alert">{invalid}</p>}
              </div>
              {(estimate.needsCheck || checks[c.id]) && (
                <Checks
                  {...{ row, assumption: check }}
                  change={(v) => {
                    change();
                    confirm({ ...checks, [c.id]: { ...check, ...v } });
                  }}
                />
              )}
            </div>
          );
        })}
        {!selectedCard && (
          <>
            <div className="spread paySum">
              <span>Starting monthly total</span>
              <strong>
                {valid ? gbp(active.reduce((sum, c) => sum + toPence(draft[c.id]), 0) / 100) : '—'}
              </strong>
            </div>
            <label className="spread goalLabel">
              My target
              <select
                disabled={saving}
                value={target}
                onChange={(e) => {
                  change();
                  setTarget(Number(e.target.value) || '');
                }}
              >
                <option value="">No target</option>
                {target && (target <= newest || target > newest + 60) ? (
                  <option value={target}>{monthName(target)}</option>
                ) : null}
                {Array.from({ length: 60 }, (_, i) => (
                  <option key={i} value={newest + 1 + i}>
                    {monthName(newest + 1 + i)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </section>
      <section ref={panel} tabIndex={-1} className="pane forecastPanel">
        <p>
          Estimated finish ·{' '}
          {active.length === 1 ? cardName(active[0]) : 'Across ' + active.length + ' cards'}
        </p>
        {result ? (
          <>
            <div aria-live="polite">
              <strong>{monthName(result.finish)}</strong>
              <p>
                {target && !selectedCard
                  ? diff === 0
                    ? 'Matches your target'
                    : Math.abs(diff) +
                      ' month' +
                      (Math.abs(diff) === 1 ? '' : 's') +
                      (diff > 0 ? ' after' : ' before') +
                      ' your target'
                  : result.months + ' month' + (result.months === 1 ? '' : 's')}{' '}
                · {gbp(result.interest, true)} interest
              </p>
            </div>
            <Chart
              a={saved || result}
              b={result}
              base={saved?.payment}
              pay={result.payment}
              compare={compare}
              scenario
              draftPlan={changed}
            />
            {compare && (
              <p>
                {comparison(result, saved)} Saved finish — {monthName(saved.finish)}.
              </p>
            )}
          </>
        ) : (
          <p>
            {estimates.some((e) => e.unavailable)
              ? 'An estimate needs a current statement with one standard rate for each card.'
              : active.some((c) => !draft[c.id])
                ? active.length === 1
                  ? 'Choose a monthly payment to see the estimate.'
                  : 'Enter an amount for each card to see the combined estimate.'
                : estimates.some((e) => e.month !== estimates[0].month)
                  ? 'The latest statements cover different months. A combined estimate needs the same month for each balance.'
                  : 'A combined estimate needs a valid payment and a current single-rate statement for each balance.'}
          </p>
        )}
        {(active.length > 1 || !result) && (
          <dl className="statementLines savedResults">
            {estimates.map((estimate, i) => (
              <div key={estimate.id}>
                <dt>{cardName(active[i])}</dt>
                <dd>
                  {!draft[active[i].id] && !estimate.needsCheck && !estimate.unavailable
                    ? 'No payment entered'
                    : estimate.reason ||
                      monthLabel(estimate.finish) + ' · ' + gbp(estimate.interest, true) + ' interest'}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!selectedCard && active.length < cards.length && (
          <p>Cards with zero or credit balances are excluded.</p>
        )}
        <div className="scenarioActions">
          <Button className="cta compact" disabled={!valid || !changed || saving || !!busy} onClick={submit}>
            {saving ? 'Saving…' : 'Save scenario'}
          </Button>
          <button className="link" disabled={saving} onClick={reset}>
            Undo edits
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <p role="status">
          {message ||
            (changed
              ? selectedCard
                ? 'Unsaved amount for this card.'
                : 'Unsaved scenario. Choose Save scenario to keep the amounts and target month.'
              : saved
                ? 'Your saved scenario.'
                : 'Enter an amount to explore your payments.')}
        </p>
      </section>
      <ResultsNote />
      <p className="explainPlan">
        Illustration only. Each estimate starts from the statement balance, with the first payment the
        following month. It assumes unchanged rates, no new spending or fees and fixed payments that stop as
        each card clears. We use the effective rate where marked, otherwise the annual rate divided by 12.
        Minimums can change. Saving a scenario doesn’t make a payment.
      </p>
    </div>
  );
}

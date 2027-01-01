import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Files, LockKeyhole, CreditCard, AlertCircle } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { readPDF } from './reader';
import { monthLabel } from './history.mjs';
import { cardName } from './saved-plan.mjs';
import { gbp } from './plan';
import { nextCard } from './Member';
import { readMonth } from './import-months.mjs';
import { headerHints, suggestCards, reviewCards } from './card-groups.mjs';

const countLabel = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
function hint(entries) {
  const { name } = entries.find((i) => i.report.comparison.name)?.report.comparison || {};
  const ending = entries.find((i) => i.ending)?.ending;
  return [entries.find((i) => i.alias)?.alias || name, ending && '•• ' + ending].filter(Boolean).join(' ');
}

export function ImportMonths({ batch, busy, save, close }) {
  const { files, user, card, provider } = batch;
  const cards = user.cards;
  const [draft, setDraft] = useState(null),
    [position, step] = useState(1);
  const [error, fail] = useState('');
  const saving = useRef(false);
  useEffect(() => {
    let stopped = false;
    async function scan() {
      const results = [];
      for (const file of files) {
        step(results.length + 1);
        const item = await readMonth(file, readPDF, () => {}, headerHints);
        if (stopped) return;
        results.push(item);
      }
      setDraft(suggestCards(results, cards, card));
    }
    scan();
    return () => {
      stopped = true;
    };
  }, [files, cards, card]);
  const brand = (
    <div className="eyebrow">
      <Files size={17} />
      Statement Check Plus
    </div>
  );
  if (!draft)
    return (
      <div className="importMonths">
        {brand}
        <h2 id="title" role="status">
          Reading PDF {position} of {files.length}
        </h2>
        <progress max={files.length} value={position - 1} aria-label="Statements read" />
        <p>Your PDFs stay on this device.</p>
        <button className="link" onClick={close}>
          Cancel
        </button>
      </div>
    );
  const { groups, changes, bundles, issue, count, reports, omitted } = reviewCards(
    draft,
    cards,
    card,
    provider,
  );
  const destinations = [
    ...cards,
    ...groups.filter((g) => g.id > 0 && !g.saved).map((g) => ({ id: g.id, name: draft.names[g.id] })),
  ];
  const unused = nextCard(destinations);
  const assigned = groups.filter((g) => g.id > 0);
  const unresolved = groups.find((g) => g.id === 0);
  function move(entries, value) {
    const targets = new Map(draft.targets);
    for (const item of entries) targets.set(item, Number(value));
    const names = { ...draft.names };
    for (const id of Object.keys(names)) if (![...targets.values()].includes(Number(id))) delete names[id];
    setDraft({ ...draft, targets, names });
    fail('');
  }
  function picker(entries, id, label) {
    return (
      <select aria-label={label} value={id} disabled={!!busy} onChange={(e) => move(entries, e.target.value)}>
        {id === 0 && (
          <option value="0" disabled>
            Choose a card
          </option>
        )}
        {destinations.map((c) => (
          <option key={c.id} value={c.id}>
            {cardName(c)}
            {c.rows
              ? ' · ' + monthLabel(c.rows.at(-1).month) + ' · ' + gbp(c.rows.at(-1).balance / 100)
              : ' · New'}
          </option>
        ))}
        {unused && <option value={unused}>New card</option>}
        <option value="-1">Leave out</option>
      </select>
    );
  }
  async function submit(e) {
    e.preventDefault();
    if (saving.current || busy || issue || !count) return;
    saving.current = true;
    fail('');
    try {
      await save({ groups: changes }, reports, omitted);
    } catch (e) {
      fail(e.message);
      saving.current = false;
    }
  }
  return (
    <form className="importMonths" onSubmit={submit}>
      {brand}
      <h2 id="title">Review your statements</h2>
      <p>
        {unresolved
          ? 'Some PDFs need a card. Choose where they belong or leave them out.'
          : assigned.length
            ? 'Check the groups below. Expand a card to move a PDF or change where it’s saved.'
            : 'There are no statements ready to save.'}
      </p>
      <div className="importList" role="group" aria-label="Selected PDFs">
        {groups.map(({ id, entries, list, saved, error: problem, added }) => {
          const title =
            id === 0
              ? 'Needs review'
              : id === -1
                ? 'Left out'
                : cardName(destinations.find((c) => c.id === id));
          const tag = id > 0 ? hint(entries) : '';
          const first = entries.at(-1).row.month,
            last = entries[0].row.month;
          const range =
            (first === last
              ? ''
              : (Math.floor(first / 12) === Math.floor(last / 12)
                  ? monthLabel(first).split(' ')[0]
                  : monthLabel(first)) + ' – ') + monthLabel(last);
          const summary =
            id > 0
              ? [
                  saved ? 'Saved card' : 'New card',
                  tag !== title && tag,
                  range,
                  !tag && !saved && gbp(entries[0].row.balance / 100),
                ]
                  .filter(Boolean)
                  .join(' · ')
              : '';
          return (
            <details key={id} className="importGroup" open={id === 0 || !!problem || groups.length === 1}>
              <summary>
                {problem ? <AlertCircle size={20} /> : <CreditCard size={20} />}
                <span>
                  <b>{title}</b>
                  {summary && <small>{summary}</small>}
                  {id > 0 && added < entries.length && (
                    <small className="importReason">
                      {entries.length - added} {problem ? 'to check' : 'already saved'}
                    </small>
                  )}
                </span>
                <strong>{countLabel(entries.length, 'PDF')}</strong>
                <ChevronDown size={17} />
              </summary>
              {id > 0 && (
                <div className="importSettings">
                  <label className="importTarget">
                    Save group to{picker(entries, id, 'Save ' + title + ' group to')}
                  </label>
                  {!saved && (
                    <Input
                      label="Card nickname (optional)"
                      placeholder={'Card ' + id}
                      maxLength={22}
                      disabled={!!busy}
                      value={draft.names[id] || ''}
                      onChange={(e) => {
                        setDraft({ ...draft, names: { ...draft.names, [id]: e.target.value } });
                        fail('');
                      }}
                    />
                  )}
                </div>
              )}
              {id === 0 &&
                bundles.length > 0 &&
                bundles.map((bundle, index) => {
                  const label = hint(bundle) || 'Group ' + (index + 1);
                  return (
                    <label key={index} className="importTarget">
                      {label} · {countLabel(bundle.length, 'PDF')} · {gbp(bundle[0].row.balance / 100)}
                      {picker(bundle, id, 'Assign ' + label)}
                    </label>
                  );
                })}
              {id === 0 && !bundles.length && entries.length > 1 && (
                <label className="importTarget">
                  Assign all unmatched PDFs{picker(entries, id, 'Assign all unmatched PDFs')}
                </label>
              )}
              {problem && id > 0 && (
                <p className="error" role="alert">
                  {problem}
                </p>
              )}
              {entries.map((item, i) => (
                <div className="importLine" key={item.report.comparison.textHash}>
                  <span>
                    <b>{monthLabel(item.row.month)}</b> · {gbp(item.row.balance / 100)}
                    <small title={item.name}>{item.name}</small>
                    {hint([item]) && <small>{hint([item])}</small>}
                    {list[i].note && <small className="importReason">{list[i].note}</small>}
                  </span>
                  {picker([item], id, 'Card for ' + item.name)}
                </div>
              ))}
            </details>
          );
        })}
        {draft.skipped.length > 0 && (
          <details className="importGroup" open={!groups.length}>
            <summary>
              <AlertCircle size={20} />
              <b>Skipped</b>
              <strong>{countLabel(draft.skipped.length, 'PDF')}</strong>
              <ChevronDown size={17} />
            </summary>
            {draft.skipped.map(({ name, note }, i) => (
              <p key={i}>
                {name}
                <br />
                {note}
              </p>
            ))}
          </details>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className="importSummary" role="status">
        {unresolved
          ? unresolved.entries.length + (unresolved.entries.length === 1 ? ' needs review' : ' need review')
          : issue
            ? 'Check the highlighted cards'
            : count
              ? countLabel(count, 'statement') +
                (changes.length === 1 ? ' for ' : ' across ') +
                countLabel(changes.length, 'card')
              : 'Nothing new to save'}
        {omitted > 0 ? ' · ' + omitted + ' skipped' : ''}
      </p>
      <div className="importButtons">
        <button className="link" type="button" disabled={!!busy} onClick={close}>
          {count || unresolved ? 'Cancel' : 'Close'}
        </button>
        <Button type="submit" className="cta compact" disabled={!!busy || !!issue || !count}>
          {busy || (count ? 'Save ' + countLabel(count, 'statement') : 'Save statements')}
        </Button>
      </div>
      <p className="localPdfs">
        <LockKeyhole size={14} /> PDFs stay on this device
      </p>
    </form>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Check, Files, LockKeyhole, AlertCircle } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { readPDF } from './reader';
import { monthLabel } from './history.mjs';
import { cardName } from './saved-plan.mjs';
import { gbp } from './plan';
import { nextCard } from './Member';
import { readMonth, reviewMonths } from './import-months.mjs';

export function ImportMonths({ batch, busy, save, close }) {
  const { files, user, card, provider } = batch;
  const cards = user.cards,
    unused = nextCard(cards);
  const [target, choose] = useState(card || (!cards.length ? unused : ''));
  const [name, rename] = useState('');
  const [items, setItems] = useState(null),
    [position, step] = useState(1);
  const [excluded, exclude] = useState(new Set());
  const [error, fail] = useState('');
  const saving = useRef(false);
  useEffect(() => {
    let stopped = false;
    async function scan() {
      const results = [];
      // Read one PDF at a time so iPhones never decode a whole folder at once.
      for (const file of files) {
        step(results.length + 1);
        const item = await readMonth(file, readPDF, () => {});
        if (stopped) return;
        results.push(item);
      }
      setItems(results.sort((a, b) => (b.row?.month ?? 0) - (a.row?.month ?? 0)));
    }
    scan();
    return () => {
      stopped = true;
    };
  }, [files]);
  const selected = cards.find((c) => c.id === target);
  if (!items)
    return (
      <div className="importMonths">
        <div className="eyebrow">
          <Files />
          Statement Check Plus
        </div>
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
  const { list, rows, issue } = reviewMonths(
    items,
    selected?.rows,
    excluded,
    target === card ? provider : null,
  );
  const skipped = list.length - rows.length;
  async function submit(e) {
    e.preventDefault();
    if (saving.current || busy || !target || !rows.length || issue) return;
    saving.current = true;
    fail('');
    try {
      const reports = new Map(list.filter((i) => i.checked || i.matched).map((i) => [i.row.month, i.report]));
      await save(
        { card: target, rows, ...(!selected && name.trim() ? { name: name.trim() } : {}) },
        reports,
        skipped,
      );
    } catch (e) {
      fail(e.message);
      saving.current = false;
    }
  }
  return (
    <form className="importMonths" onSubmit={submit}>
      <div className="eyebrow">
        <Files size={17} />
        Statement Check Plus
      </div>
      <h2 id="title">Review statements</h2>
      <p>Choose one card for these PDFs. Untick any you want to leave out.</p>
      <label className="importTarget">
        Save to
        <select
          required
          value={target}
          disabled={!!busy}
          onChange={(e) => {
            choose(Number(e.target.value));
            fail('');
          }}
        >
          <option value="" disabled>
            Choose a card
          </option>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              {cardName(c)} · {monthLabel(c.rows.at(-1).month)} · {gbp(c.rows.at(-1).balance / 100)}
            </option>
          ))}
          {unused && <option value={unused}>New card</option>}
        </select>
      </label>
      {unused && target === unused && (
        <Input
          label="Card nickname (optional)"
          placeholder={'Card ' + unused}
          maxLength={22}
          disabled={!!busy}
          value={name}
          onChange={(e) => {
            rename(e.target.value);
            fail('');
          }}
        />
      )}
      <div className="importList" role="group" aria-label="Selected PDFs">
        {list.map(({ name, row, note, checked, selectable, matched }, i) => (
          <label className="importLine" key={i}>
            {selectable ? (
              <input
                type="checkbox"
                disabled={!!busy}
                checked={checked}
                onChange={() => {
                  const next = new Set(excluded);
                  if (checked) next.add(items[i]);
                  else next.delete(items[i]);
                  exclude(next);
                  fail('');
                }}
              />
            ) : matched ? (
              <Check size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>
              <b>{row ? monthLabel(row.month) : 'Skipped'}</b>
              <small title={name}>{name}</small>
              {note && <small className="importReason">{note}</small>}
            </span>
            {row && <strong>{gbp(row.balance / 100)}</strong>}
          </label>
        ))}
      </div>
      {(issue || error) && (
        <p role="alert" className="error">
          {error || issue}
        </p>
      )}
      <p className="importSummary" role="status">
        {target
          ? rows.length + ' selected' + (skipped ? ' · ' + skipped + ' skipped' : '')
          : files.length + ' PDFs'}{' '}
        · <LockKeyhole size={14} /> PDFs stay on your device
      </p>
      <div className="importButtons">
        <button className="link" type="button" disabled={!!busy} onClick={close}>
          {rows.length ? 'Cancel' : 'Close'}
        </button>
        <Button type="submit" className="cta compact" disabled={!!busy || !target || !!issue || !rows.length}>
          {busy ||
            (target && rows.length
              ? 'Save ' + rows.length + (rows.length === 1 ? ' month' : ' months')
              : 'Save statements')}
        </Button>
      </div>
    </form>
  );
}

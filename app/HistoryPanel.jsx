import { useState, useRef } from 'react';
import { CardFacts } from './CardFacts';
import { savedFacts } from './card-facts.mjs';
import { LockKeyhole, FilePlus2, ChartSpline } from 'lucide-react';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { gbp } from './plan';
import { readPDF } from './reader';
import { combine, summarise, monthLabel, protect, unlock, totalFor, maxFileBytes } from './history.mjs';

const figure = (pence) => (pence == null ? '—' : gbp(pence / 100, true));
export function BalanceChart({ rows, initialMonth, cardDetails = false, combined = false }) {
  const [selected, setSelected] = useState(initialMonth);
  const [offset, setOffset] = useState(() => {
    const index = rows.findIndex((r) => r.month === initialMonth);
    return index < 0 ? 0 : Math.max(0, rows.length - index - 6);
  });
  const end = Math.max(1, rows.length - offset);
  const page = rows.slice(Math.max(0, end - 6), end);
  const active = page.find((row) => row.month === selected) ?? page.at(-1);
  const previous = cardDetails && rows.find((row) => row.month === active.month - 1);
  const max = Math.max(...page.map((r) => r.balance), 1);
  const low = Math.min(...page.map((r) => r.balance), 0);
  const zero = (100 * -low) / (max - low);
  const change = active.previousBalance == null ? null : active.balance - active.previousBalance;
  return (
    <>
      <div className="monthlyCompare">
        <div>
          <div
            className="bars monthlyBars"
            style={{ gridTemplateColumns: 'repeat(' + page.length + ',1fr)' }}
            role="group"
            aria-label="Choose a monthly balance"
          >
            {page.map((row) => (
              <button
                key={row.month}
                aria-label={monthLabel(row.month) + ' ' + figure(row.balance)}
                aria-pressed={row === active}
                onClick={() => setSelected(row.month)}
              >
                <span className="columnSpace">
                  <i
                    style={{
                      height: (Math.abs(row.balance) / (max - low)) * 100 + '%',
                      bottom: zero + (Math.min(0, row.balance) / (max - low)) * 100 + '%',
                    }}
                  />
                  <span style={{ bottom: zero + '%' }} />
                </span>
                <b>{monthLabel(row.month).replace(' 20', ' ’')}</b>
              </button>
            ))}
          </div>
          {rows.length > 6 && (
            <div className="spread">
              <button className="link" disabled={end <= 6} onClick={() => setOffset(offset + 6)}>
                ← Earlier
              </button>
              <button className="link" disabled={!offset} onClick={() => setOffset(offset - 6)}>
                Later →
              </button>
            </div>
          )}
        </div>
        <div aria-live="polite">
          <strong>
            {monthLabel(active.month)} · {figure(active.balance)}
          </strong>
          <p>
            {change == null
              ? 'Opening balance unavailable'
              : change === 0
                ? 'Balance unchanged'
                : figure(Math.abs(change)) +
                  (change > 0 ? ' higher' : ' lower') +
                  ' than the opening balance'}
          </p>
          <dl>
            {[
              ['Net spending', active.spending],
              ['Payments', active.paymentsReceived],
              ['Interest', active.interest],
              ['Fees', active.fees],
            ].map(([name, value]) => (
              <div className="spread" key={name}>
                <dt>{name}</dt>
                <dd>{value == null ? 'Unknown' : figure(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {cardDetails && (
        <CardFacts
          embedded
          combined={combined}
          facts={{ ...savedFacts(active), period: monthLabel(active.month) }}
          previous={previous && savedFacts(previous)}
        />
      )}
    </>
  );
}
export function HistoryPanel({ data, replace, addFiles, rows, update, saved, syncing }) {
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [note, setNote] = useState(''),
    [mode, setMode] = useState('');
  const [file, setFile] = useState(null);
  const input = useRef(null);
  function chooseMode(next) {
    setMode(next);
    setFile(null);
    setError('');
    setNote('');
  }
  const first = rows[0],
    last = rows.at(-1);
  if (!last)
    return (
      <p className="historyStrip">
        Plus needs a clear statement date and closing balance to build a history. You can still check this
        report.
      </p>
    );
  const gap = last.month - first.month + 1 !== rows.length;
  const interest = totalFor(rows, 'interest');
  const difference = last.balance - (first.previousBalance ?? first.balance);
  const bank = data.comparison?.name;
  async function add(pdf) {
    if (!pdf || busy) return;
    chooseMode('');
    setBusy('Opening PDF…');
    try {
      const report = await readPDF(pdf, setBusy);
      const row = summarise(report);
      if (!row) throw Error('Choose a statement with a clear date and closing balance.');
      if (bank && report.comparison?.name && bank !== report.comparison.name)
        throw Error(
          'This PDF appears to be from a different provider. Choose a statement for the same card.',
        );
      const next = combine(rows, [row]);
      await update(next);
      replace(report);
      setNote(monthLabel(row.month) + ' saved.');
    } catch (e) {
      setError(
        /^(Choose|This |No statement|We couldn|The closing|[A-Z][a-z]{2} 20)/.test(e.message)
          ? e.message
          : 'Unable to add that PDF. Choose a text-based statement.',
      );
    } finally {
      setBusy('');
    }
  }
  async function transfer(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.pass.value;
    if (busy) return;
    setError('');
    setNote('');
    if (mode === 'save' && password !== form.elements.repeat.value) {
      setError('The passwords don’t match.');
      return;
    }
    setBusy('Working on this device…');
    try {
      if (mode === 'save') {
        const bytes = await protect(rows, saved, password);
        const link = document.createElement('a');
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        link.href = url;
        link.download = 'statement-check.scplus';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        setNote('Download requested. Keep the latest .scplus file and your password for next month.');
      } else {
        if (!file || file.size > maxFileBytes)
          throw Error('Choose a Statement Check history file under 512 KB.');
        const recovered = await unlock(new Uint8Array(await file.arrayBuffer()), password);
        if (recovered.rows.at(-1).month > last.month)
          throw Error('Open your newest PDF first, then load this history.');
        const next = combine(rows, recovered.rows, true);
        await update(next, recovered.payment ?? saved);
        setNote('History loaded and saved to Plus.');
      }
      setMode('');
      setFile(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  return (
    <section className="historyStrip" aria-label="Plus history">
      <div className="historyHead">
        <div>
          <strong>
            <ChartSpline size={20} />
            My Progress · {rows.length} {rows.length === 1 ? 'statement' : 'statements'}
          </strong>
          <p>Select one or more PDFs for this card.</p>
        </div>
        <input
          ref={input}
          multiple
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files);
            e.target.value = '';
            if (files.length > 1) addFiles(files);
            else add(files[0]);
          }}
        />
        <Button
          className="alt compact"
          variant="secondary"
          disabled={!!busy || syncing}
          onClick={() => input.current.click()}
        >
          <FilePlus2 size={17} />
          Add statements
        </Button>
      </div>
      {rows.length > 1 && (
        <>
          <p className="period">
            {monthLabel(first.month)} – {monthLabel(last.month)} ·{' '}
            {difference === 0
              ? 'Balance unchanged'
              : figure(Math.abs(difference)) + (difference < 0 ? ' lower' : ' higher')}{' '}
            since the {first.previousBalance == null ? 'first closing' : 'first opening'} balance
            {interest !== null ? ' · ' + gbp(interest, true) + ' interest across these statements' : ''}.
          </p>
          {gap && <p role="status">There are gaps in this history. Totals only include the months shown.</p>}
          <BalanceChart key={rows.length} rows={rows} initialMonth={summarise(data)?.month} />
          <details>
            <summary>View all figures or remove a month</summary>
            <div className="monthScroll" tabIndex={0}>
              <table>
                <caption>Statement history · missing values are shown as a dash</caption>
                <thead>
                  <tr>
                    {['Month', 'Net spending', 'Payments', 'Interest', 'Fees', 'Balance', ''].map((k) => (
                      <th scope="col" key={k}>
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.month}>
                      <th scope="row">{monthLabel(r.month)}</th>
                      {['spending', 'paymentsReceived', 'interest', 'fees', 'balance'].map((k) => (
                        <td key={k}>{figure(r[k])}</td>
                      ))}
                      <td>
                        {r === last ? (
                          'Current'
                        ) : (
                          <button
                            className="link"
                            aria-label={'Remove ' + monthLabel(r.month)}
                            disabled={!!busy || syncing}
                            onClick={() => {
                              chooseMode('');
                              update(rows.filter((item) => item.month !== r.month)).catch((e) =>
                                setError(e.message),
                              );
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      <div className="historyLinks">
        <button className="link" disabled={!!busy || syncing} onClick={() => chooseMode('save')}>
          <LockKeyhole size={15} />
          Download backup
        </button>
        <button className="link" disabled={!!busy || syncing} onClick={() => chooseMode('load')}>
          Restore backup
        </button>
        {saved != null && <span>Saved scenario · {figure(saved)}/month</span>}
      </div>
      {mode && (
        <form className="transfer" method="post" key={mode} onSubmit={transfer}>
          <p>
            {mode === 'save'
              ? 'Save monthly figures and your saved payment scenario in an encrypted file. Keep the password safe. We can’t reset it. PDFs and personal identifiers are excluded.'
              : 'Choose the .scplus file for this card. Matching months are merged. A saved payment in the file replaces your saved scenario.'}
          </p>
          {mode === 'load' && (
            <label>
              History file{' '}
              <input type="file" required accept=".scplus" onChange={(e) => setFile(e.target.files[0])} />
            </label>
          )}
          <div className="passFields">
            <Input
              name="pass"
              type="password"
              label="Password (12+ characters)"
              required
              minLength={12}
              autoComplete={mode === 'save' ? 'new-password' : 'off'}
            />
            {mode === 'save' && (
              <Input
                name="repeat"
                type="password"
                label="Repeat password"
                required
                minLength={12}
                autoComplete="new-password"
              />
            )}
          </div>
          <div className="historyLinks">
            <Button type="submit" disabled={!!busy || syncing} className="cta compact">
              {mode === 'save' ? 'Download encrypted file' : 'Open history'}
            </Button>
            <button
              type="button"
              className="link"
              disabled={!!busy || syncing}
              onClick={() => chooseMode('')}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {(busy || note) && <p role="status">{busy || note}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

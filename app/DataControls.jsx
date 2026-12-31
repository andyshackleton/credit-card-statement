import { useState } from 'react';
import { ChevronRight, Download, Trash2, CalendarDays, ShieldCheck } from 'lucide-react';
import { Popup } from './AccountUI';
import { Button } from './arc/button/button';
import { Input } from './arc/input/input';
import { dataCopy } from './data-copy.mjs';

export function DataLink({ open }) {
  return (
    <button className="dialogItem" onClick={open}>
      <ShieldCheck size={18} />
      Your data
      <ChevronRight size={17} />
    </button>
  );
}
const date = (value) =>
  new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/London',
  });

export function DataControls({ profile, manageData, demo, close, exit }) {
  const [confirming, confirm] = useState(false),
    [typed, type] = useState(''),
    [busy, wait] = useState(''),
    [error, fail] = useState(''),
    [downloaded, done] = useState(false),
    [finished, finish] = useState(false);
  const plus = !!profile.cards;
  const count = plus ? profile.cards.reduce((n, c) => n + c.rows.length, 0) : 0;
  const inactive = demo ? '31 December 2027' : profile.inactiveAt && date(profile.inactiveAt);
  async function download() {
    wait('download');
    fail('');
    done(false);
    try {
      const copy = demo
        ? {
            ...dataCopy(
              {
                plus,
                lastVerifiedAt: '2026-12-31T12:00:00Z',
                inactiveAt: '2027-12-31T12:00:00Z',
                freeUsage: plus
                  ? null
                  : { month: '2026-12', uploads: profile.uploads, distinctStatements: 3 - profile.left },
              },
              profile,
            ),
            fictional: true,
          }
        : (await manageData('export')).copy;
      if (!copy?.service) throw Error('No account copy received. Please try again.');
      const link = document.createElement('a');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }),
      );
      link.href = url;
      link.download = demo ? 'statement-check-example.json' : 'statement-check-data.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      done(true);
    } catch (e) {
      fail(e.message);
    } finally {
      wait('');
    }
  }
  async function erase() {
    if (typed !== 'DELETE' || busy) return;
    fail('');
    wait('erase');
    try {
      if (demo) {
        finish(true);
        return;
      }
      const result = await manageData('erase', typed);
      if (!result?.deleted) throw Error('Deletion could not be confirmed.');
    } catch (e) {
      fail(e.message);
    } finally {
      wait('');
    }
  }
  if (finished)
    return (
      <Popup title="Example complete" close={exit}>
        <p role="status">
          This was a simulated deletion. No real account was changed. Opening the example again restores the
          fictional data.
        </p>
        <Button className="cta compact" onClick={exit}>
          Exit example
        </Button>
      </Popup>
    );
  const cancel = () => {
    confirm(false);
    type('');
    fail('');
  };
  return (
    <Popup
      key={String(confirming)}
      title={confirming ? 'Delete account?' : 'Your data'}
      close={busy ? () => {} : close}
    >
      <div className="dataControls">
        <div className="dataTier">
          <ShieldCheck size={16} />
          {plus ? 'Plus' : 'Free'} · {demo ? 'Fictional example' : 'My account'}
        </div>
        {confirming ? (
          <>
            <p>
              {demo ? 'This only simulates deletion. ' : ''}You’ll lose your account,{' '}
              {plus
                ? 'all saved cards, statement history, plans and pending reminders'
                : 'monthly usage and the report in this tab'}
              . This ends all sign-ins and cannot be undone.
            </p>
            <p>
              Files, calendar entries and emails already sent or on their way can’t be recalled. Short-term
              request limits still apply.
            </p>
            {!demo && <p>For security, confirm within 10 minutes of signing in.</p>}
            <Input
              label="Type DELETE to confirm"
              value={typed}
              maxLength={6}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => type(e.target.value)}
            />
            <Button
              className="cta compact eraseAccount"
              disabled={!!busy || typed !== 'DELETE'}
              onClick={erase}
            >
              {busy ? 'Deleting…' : demo ? 'Simulate deletion' : 'Permanently delete account'}
            </Button>
            <button className="link keepAccount" disabled={!!busy} onClick={cancel}>
              Keep my account
            </button>
          </>
        ) : (
          <>
            <h3>What we keep</h3>
            <p>
              {plus
                ? profile.cards.length +
                  ' ' +
                  (profile.cards.length === 1 ? 'card' : 'cards') +
                  ' · ' +
                  count +
                  ' saved ' +
                  (count === 1 ? 'statement' : 'statements') +
                  '. Your figures, names, plan and reminder settings are encrypted.'
                : profile.uploads +
                  ' ' +
                  (profile.uploads === 1 ? 'upload' : 'uploads') +
                  ' this month. We save a count and statement markers. Your report stays in this tab.'}
            </p>

            <div className="dataExpiry">
              <CalendarDays size={19} />
              <div>
                <strong>{inactive ? 'Inactive from ' + inactive : '12 months after sign-in'}</strong>
                <p>
                  Sign in within 12 months to keep your data. After that, your next verified sign-in starts
                  fresh. Daily cleanup is paused.
                </p>
              </div>
            </div>

            <p>Your JSON copy is unencrypted. Keep it private.</p>
            <Button className="cta compact" disabled={!!busy} onClick={download}>
              <Download size={17} />
              {busy ? 'Preparing…' : demo ? 'Download example' : 'Download my data'}
            </Button>
            {downloaded && <p role="status">Download requested. Check your browser’s downloads.</p>}
            <button
              className="dialogItem deleteLink"
              disabled={!!busy}
              onClick={() => {
                fail('');
                confirm(true);
              }}
            >
              <Trash2 size={18} />
              Delete account
              <ChevronRight size={17} />
            </button>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Popup>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Mail, CalendarPlus, ChevronRight, X, Check } from 'lucide-react';
import { Button } from './arc/button/button';
import { calendarReminder, dayLabel, paymentAlerts, todayUK } from './reminders.mjs';

const count = (n) => (n === 1 ? '1 day' : n + ' days');
const dueText = (a) =>
  a.remaining === 0 ? 'due today' : a.remaining === 1 ? 'due tomorrow' : 'due in ' + count(a.remaining);

function AlertSettings({ alerts, save, close, demo }) {
  const [id, select] = useState(alerts[0].id);
  const current = alerts.find((a) => a.id === id) ?? alerts[0];
  const [days, setDays] = useState(current.days);
  const [emailAlert, setEmail] = useState(current.emailAlert);
  const [dueAlert, setDue] = useState(current.dueAlert);
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [saved, notify] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const change = (days, email = emailAlert, due = dueAlert) => {
    setEmail(!!days && email);
    setDue(!!days && email && due);
    setDays(days);
    notify(false);
    fail('');
  };
  const valid = current.due != null && current.remaining >= 0;
  const start = valid && days ? current.due - days : null;
  const dirty = days !== current.days || emailAlert !== current.emailAlert || dueAlert !== current.dueAlert;
  const emailDate =
    start != null && days <= current.remaining ? start : dueAlert && valid ? current.due : null;
  const calendar = !dirty && valid && calendarReminder(current, demo);
  function download() {
    const event = calendarReminder(current, demo);
    if (!event)
      return fail('The calendar alert time has passed. Choose fewer days or use the in-app reminder.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([event], { type: 'text/calendar;charset=utf-8' }));
    link.download = demo ? 'sample-payment-reminder.ics' : 'payment-reminder.ics';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || !dirty) return;
    wait(true);
    fail('');
    try {
      await save({
        card: current.id,
        days,
        emailAlert,
        dueAlert,
        emailConsent: emailAlert && (!current.emailAlert || (dueAlert && !current.dueAlert)),
      });
      notify(true);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="accountDialog alertDialog"
      aria-labelledby="alertsTitle"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close();
      }}
    >
      <div>
        <div className="spread">
          <h2 id="alertsTitle">Payment alerts</h2>
          <button className="closeAccount" disabled={busy} onClick={close} aria-label="Close alerts">
            <X size={20} />
          </button>
        </div>
        <p>
          {demo
            ? 'Try these settings with fictional cards. No emails are sent.'
            : 'Choose when to see a reminder in My Progress.'}
        </p>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <label className="alertField">
              Card
              <select
                value={current.id}
                onChange={(e) => {
                  const a = alerts.find((a) => a.id === Number(e.target.value));
                  select(a.id);
                  change(a.days, a.emailAlert, a.dueAlert);
                }}
              >
                {alerts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.due != null ? ' · ' + dayLabel(a.due) : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="alertField">
              Remind me
              <select value={days} onChange={(e) => change(Number(e.target.value))}>
                <option value="0">Off</option>
                {Array.from({ length: 30 }, (_, i) => (
                  <option value={i + 1} key={i}>
                    {count(i + 1)} before payment is due
                  </option>
                ))}
              </select>
            </label>
            {days > 0 && (
              <div className="emailSettings">
                <label>
                  <Mail size={18} aria-hidden="true" /> Email me a reminder
                  <input
                    type="checkbox"
                    role="switch"
                    checked={emailAlert}
                    onChange={(e) => change(days, e.target.checked)}
                  />
                </label>
                {emailAlert && (
                  <>
                    <small>
                      We’ll store your verified address encrypted and use it to send reminders through Resend.
                    </small>
                    <label>
                      Also email me on the due date
                      <input
                        type="checkbox"
                        role="switch"
                        checked={dueAlert}
                        onChange={(e) => change(days, true, e.target.checked)}
                      />
                    </label>
                  </>
                )}
              </div>
            )}
            <div className="alertDates" aria-live="polite">
              <Bell size={19} aria-hidden="true" />
              <div>
                <b>
                  {!days
                    ? 'Alerts off'
                    : !valid
                      ? 'Waiting for a due date'
                      : start != null && days >= current.remaining
                        ? 'Reminder active today'
                        : 'Alert from ' + dayLabel(start)}
                </b>
                <span>
                  {valid
                    ? 'Payment due ' + dayLabel(current.due)
                    : current.due == null
                      ? 'No confirmed payment date. Check the latest PDF.'
                      : 'The last due date has passed. Add the next statement.'}
                </span>
                {emailAlert && valid && (
                  <span>
                    {emailDate != null
                      ? 'Email from 9 am UK time on ' +
                        dayLabel(emailDate) +
                        (dueAlert && emailDate !== current.due ? ' and the due date.' : '.')
                      : 'The advance email date has passed. This setting applies to future statements.'}
                  </span>
                )}
              </div>
            </div>
            {(dirty || saved || busy) && (
              <Button className="cta compact" type="submit" disabled={!dirty || busy}>
                {busy ? (
                  'Saving…'
                ) : saved ? (
                  <>
                    <Check size={17} />
                    Saved
                  </>
                ) : (
                  'Save alert'
                )}
              </Button>
            )}
            {calendar && (
              <div className="alertCalendar">
                <button type="button" onClick={download}>
                  <CalendarPlus size={18} aria-hidden="true" />
                  {demo ? 'Add sample to calendar' : 'Add to calendar'}
                </button>
                <small>
                  Import the file for a one-off alert at 9 am UK time on {dayLabel(start)}. Later changes
                  won’t update your calendar.
                </small>
              </div>
            )}
          </fieldset>
        </form>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <p className="alertHelp">
          {demo ? 'Changes reset on refresh. ' : ''}We can’t tell if you’ve already paid.
        </p>
      </div>
    </dialog>
  );
}
export function PaymentAlerts({ cards, save, demo = false, disabled = false }) {
  const [today, setToday] = useState(() => todayUK());
  const [open, show] = useState(false);
  useEffect(() => {
    const update = () => setToday(todayUK());
    const timer = setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const alerts = paymentAlerts(cards, today);
  if (!alerts.length) return null;
  const active = alerts.filter((a) => a.active);
  const next = active[0] || alerts.find((a) => a.days && a.due != null && a.remaining >= 0);
  const Icon = active.length ? BellRing : Bell;
  const title =
    active.length === 1
      ? next.name + ' · ' + dueText(next)
      : active.length > 1
        ? active.length + ' payment reminders'
        : 'Payment alerts';
  const detail =
    active.length > 1
      ? active.map((a) => a.name + ' · ' + dayLabel(a.due)).join('  /  ')
      : active.length
        ? 'Due ' + dayLabel(next.due) + ' · Check if already paid'
        : next
          ? next.name + ' · Alert ' + dayLabel(next.start)
          : alerts.every((a) => !a.days)
            ? 'Off for all cards'
            : 'No upcoming dates found';
  return (
    <>
      <button
        type="button"
        className={'alertBar' + (active.length ? ' isDue' : '')}
        onClick={() => show(true)}
        aria-haspopup="dialog"
        disabled={disabled}
      >
        <span className="alertBell">
          <Icon size={20} />
        </span>
        <span aria-live="polite">
          <b>{title}</b>
          <small>{detail}</small>
          {alerts.some((a) => a.emailAlert) && (
            <small className="mailOn">
              <Mail size={14} aria-hidden="true" /> Email on for {alerts.filter((a) => a.emailAlert).length}{' '}
              {alerts.filter((a) => a.emailAlert).length === 1 ? 'card' : 'cards'}
            </small>
          )}
        </span>
        <span>
          Manage
          <ChevronRight size={16} />
        </span>
      </button>
      {open && <AlertSettings alerts={alerts} save={save} close={() => show(false)} demo={demo} />}
    </>
  );
}

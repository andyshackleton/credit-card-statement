import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Member } from './SavedPlus';
import { Popup } from './AccountUI';
import { cards, names, defaultPlan } from './portfolio.mjs';
import { historyChange, nickname } from './records.mjs';
import { cardName } from './saved-plan.mjs';
import { monthLabel } from './history.mjs';
import { todayUK } from './reminders.mjs';

// Isolated UI walkthrough. No account, request, PDF reader or browser storage.
function sampleAccount() {
  const date = new Date(todayUK() * 86400000);
  const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
  return {
    displayName: 'Alex',
    target: month + 9,
    cards: cards.map((series, i) => ({
      id: i + 1,
      name: names[i],
      payment: defaultPlan.amounts[i] * 100,
      rows: series.slice(0, 6).map((r, index) => sampleRow(i, index, month + index - 5)),
    })),
  };
}
function sampleRow(i, index, month) {
  const r = cards[i][index];
  return {
    month,
    issued: 1,
    planType: 1,
    creditLimit: [500000, 300000, 200000][i],
    dueDay: Date.UTC(Math.floor(month / 12), (month % 12) + 1, r.due.getDate()) / 86400000,
    purchaseRate: Math.round(r.rate * 10000),
    minimum: Math.round(r.minimum * 100),
    balance: Math.round(r.closing * 100),
    previousBalance: Math.round(r.opening * 100),
    spending: Math.round(r.spent * 100),
    fees: 0,
    interest: Math.round(r.charges * 100),
    paymentsReceived: Math.round(r.paid * 100),
  };
}
export function WorkspaceExample({ exit }) {
  const [profile, setProfile] = useState(sampleAccount);
  const [picker, pick] = useState(false);
  async function save(action, values) {
    const next = { ...profile, cards: historyChange(profile.cards, { action, ...values }) };
    if (action === 'plan') next.target = values.target;
    if (action === 'names') next.displayName = nickname(values.displayName);
    setProfile(next);
    return next;
  }
  const options = profile.cards.filter((c) => c.rows.length < 7 && (picker === true || c.id === picker));
  return (
    <div className="accountPreview">
      <Member
        demo
        profile={profile}
        save={save}
        back={exit}
        logout={exit}
        choose={(id) => pick(id || true)}
        remove={async (card) => {
          await save('remove', { card });
          return true;
        }}
      />
      {picker && (
        <Popup title="Add a sample statement" close={() => pick(false)}>
          <p>Only fictional statements are used here. Your changes reset when you leave.</p>
          {options.map((c) => {
            const month = c.rows.at(-1).month + 1;
            return (
              <button
                className="dialogItem"
                key={c.id}
                onClick={() => {
                  save('add', { card: c.id, row: sampleRow(c.id - 1, 6, month) });
                  pick(false);
                }}
              >
                {cardName(c)} · {monthLabel(month)}
                <ChevronRight />
              </button>
            );
          })}
          {!options.length && (
            <button
              className="dialogItem"
              onClick={() => {
                setProfile(sampleAccount());
                pick(false);
              }}
            >
              Reset the example
            </button>
          )}
        </Popup>
      )}
    </div>
  );
}

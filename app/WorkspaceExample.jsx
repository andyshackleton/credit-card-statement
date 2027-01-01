import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Member } from './SavedPlus';
import { Popup } from './AccountUI';
import { sampleAccount, sampleRow } from './portfolio.mjs';
import { historyChange, nickname } from './records.mjs';
import { cardName } from './saved-plan.mjs';
import { monthLabel } from './history.mjs';

// Isolated UI walkthrough. No account, request, PDF reader or browser storage.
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
                  save('add', { card: c.id, row: sampleRow(c.id - 1, 6) });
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

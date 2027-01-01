import { useState } from 'react';
import { example, secondExample } from './sample.mjs';
import { summarise } from './history.mjs';
import { SavedPlan } from './SavedPlan';
import { historyChange } from './records.mjs';

// This walkthrough never reads a real account or accepts a PDF.
export function Multi() {
  const [profile, update] = useState(() => ({
    cards: [example, secondExample].map((report, i) => ({
      id: i + 1,
      name: 'Sample card ' + (i + 1),
      payment: null,
      rows: [summarise(report)],
    })),
  }));
  function save(action, changes) {
    const next = { cards: historyChange(profile.cards, { action, ...changes }), target: changes.target };
    update(next);
    return next;
  }
  return (
    <div className="accountPreview">
      <p>Two fictional cards. Choose an amount for each. Changes only last for this example.</p>
      <SavedPlan demo profile={profile} save={save} />
    </div>
  );
}

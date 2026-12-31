import { ExternalLink } from 'lucide-react';
const pages = [
  'credit-card-apr-and-interest-charged.html',
  'why-credit-card-interest-was-charged.html',
  'why-interest-on-a-zero-percent-credit-card.html',
  'how-to-read-a-uk-credit-card-statement.html',
  'bank-rate-credit-card-interest.html',
  'credit-card-purchase-planner.html',
  'credit-card-interest-free-days.html',
  'how-to-pay-off-credit-card-debt-uk.html',
  'debt-avalanche-vs-debt-snowball.html',
];
const groups = [
  [
    'Understanding your statement',
    [
      [3, 'How to read a UK statement'],
      [0, 'Where to find your APR and interest charges'],
      [1, 'Why was I charged interest?'],
      [2, 'Interest on a 0% card'],
      [6, 'How interest-free days work'],
    ],
  ],
  [
    'Paying off a balance',
    [
      [7, 'How to pay off credit card debt'],
      [8, 'Smallest balance or highest rate first?'],
    ],
  ],
  [
    'Other calculators',
    [
      [5, 'Plan a credit card purchase', '#purchase-planner-title'],
      [4, 'Explore an interest rate change', '#bank-rate-title'],
    ],
  ],
];
export function Guides() {
  return (
    <>
      <h2 id="title">Guides &amp; tools</h2>
      <p>Guides and calculators open in a new tab so you can keep your report open.</p>
      <div className="guideList">
        <GuideGroups />
      </div>
    </>
  );
}
export function GuideGroups() {
  return groups.map(([title, items]) => (
    <div className="guideGroup" key={title}>
      <h3>{title}</h3>
      {items.map(([i, name, anchor]) => (
        <a key={i} target="_blank" rel="noreferrer" href={'/guides/' + pages[i] + (anchor || '')}>
          {name} <ExternalLink size={16} />
        </a>
      ))}
    </div>
  ));
}

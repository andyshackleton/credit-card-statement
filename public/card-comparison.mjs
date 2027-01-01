import {monthlyInterestRate} from './payoff.mjs';

const cardNames = [
  [/\b(?:amex|american express)\b/i, 'American Express'],
  [/\bbarclaycard\b/i, 'Barclaycard'],
  [/\b(?:hsbc|first direct|lloyds|halifax|natwest|rbs|santander|nationwide|tesco bank|virgin money|capital one|mbna|aqua|marbles|zopa|monzo|vanquis|bank of scotland|john lewis|newday|pulse|asda money)\b/i, null],
];


export async function statementHash(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function comparisonDetails(pages) {
  const header = pages[0].slice(0, 16);
  let name = '';
  for (const line of header) {
    // Skip transaction rows and use only recognised names from the statement header.
    if (/£|\d{4,}/.test(line)) continue;
    for (const [pattern, canonical] of cardNames) {
      const match = pattern.exec(line);
      if (!match) continue;
      name = canonical ?? match[0].toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()).replace(/^(Hsbc|Rbs|Mbna)$/, word => word.toUpperCase());
      break;
    }
    if (name) break;
  }
  const normalized = pages.flat().join(' ').normalize('NFKC').toLowerCase().replace(/\s/g, '');
  return {
    name,
    textHash: await statementHash(normalized),
    promotional: pages.some(lines => lines.some(line => /(?:^|[^\w.,])0(?:\.0+)?\s*%\s*(?:p\.?a\b|interest\b|offer\b|rate\b)|\b(?:promotional|introductory)\s+(?:interest|rate|offer|balance)\b/i.test(line))),
  };
}

export function comparisonCard(report, number) {
  const {metrics, rates, conflicts, comparison} = report;
  const {balance, minimum, statementDate, promoEnd} = metrics;
  const borrowingRates = rates.filter(rate => rate.label !== 'Default fees');
  const rate = borrowingRates.find(r=>r.label==='Purchases');
  const label = comparison?.name ? `${comparison.name} · Card ${number}` : `Card ${number}`;
  let reason = '';
  if (!balance || !minimum || !rate || conflicts.some(key => ['balance','minimum','rates'].includes(key))) {
    reason = 'We need a clear balance, minimum payment and annual purchase rate.';
  } else if (balance.value <= 0 || minimum.value <= 0) {
    reason = 'The statement needs a positive balance and minimum payment.';
  } else if (promoEnd || comparison?.promotional || rate.value === 0 || borrowingRates.some(item => monthlyInterestRate(item.value,item.basis) !== monthlyInterestRate(rate.value,rate.basis))) {
    reason = 'This statement shows promotional or different rates. This comparison uses one confirmed, fixed rate per card.';
  }
  return {label, balance, minimum, statementDate, rate, reason};
}

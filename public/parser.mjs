import { monthlyInterestRate, statementDay } from './payoff.mjs';

// A warning is sufficient to withhold a forecast. Never turn an unlabelled
// percentage or an APR (which may include fees) into a monthly purchase rate.
export function hasPromotion(pages) {
  return pages.some((lines) => {
    const text = lines.join(' ').replace(/\s+/g, ' ');
    return (
      /(?:^|[^\w.,])0(?:\.0+)?\s*%(?!\s*(?:cashback|cash back|fee|reward|discount)\b)/i.test(text) ||
      /\b(?:promo(?:tional)?|introductory|special)\s+(?:interest|rate|offer|balance|period)\b/i.test(text) ||
      /%\s*(?:(?:p\.?a\.?|apr|interest)\s*)?(?:until|up to and including|ends?|expires?|for (?:the first )?\d+ (?:days?|months?))\b/i.test(text)
    );
  });
}

export function mixedRates(report) {
  const rates = report.rates?.filter((r) => r.label !== 'Default fees') ?? [];
  return Boolean(
    report.rateWarning ||
      report.comparison?.promotional ||
      report.metrics.promoEnd ||
      report.conflicts.includes('rates') ||
      report.conflicts.includes('promoEnd') ||
      rates.some(
        (r) =>
          r.basis === 'APR' ||
          r.value === 0 ||
          monthlyInterestRate(r.value, r.basis) !== monthlyInterestRate(rates[0].value, rates[0].basis),
      ),
  );
}

const date =
  '(?:[0-3]?\\d[ /.-](?:[01]?\\d|Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[ /.-]20\\d{2})';

// A minus sign belongs to the amount. Never consume it as a label separator.
const amountDigits = '(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.[0-9]{2})?';
const money = '(?:(CR|DR)\\s*)?([-−]?)\\s*(?:£\\s*([-−]?)\\s*)?(' + amountDigits + ')\\s*(CR|DR)?';
function amountPattern(labels) {
  return new RegExp('^(?:' + labels + ')\\s*[:–]?\\s*' + money + '$', 'i');
}
function signedPence(match, direction = 1) {
  const [, prefix, before, after, digits, suffix] = match;
  const sign = (prefix || suffix || '').toUpperCase();
  if ((prefix && suffix) || (before && after) || (sign === 'DR' && (before || after || direction < 0)))
    return null;
  const pence = Math.round(Number(digits.replaceAll(',', '')) * 100);
  if (!Number.isSafeInteger(pence) || pence > 1e12) return null;
  if (!pence) return 0;
  return before || after || sign === 'CR' ? -pence : direction * pence;
}

const find = (pages, pattern, convert, identity = (value) => value) => {
  const fields = new Map();
  for (const [index, lines] of pages.entries()) {
    for (const line of lines) {
      const match = pattern.exec(line);
      if (!match) continue;
      const value = convert(match);
      if (value == null) continue;
      const key = identity(value);
      if (!fields.has(key)) fields.set(key, { value, page: index + 1 });
    }
  }
  return [...fields.values()];
};
const closingLabel =
  '(?:your )?new balance|statement balance|closing balance|total balance|outstanding balance';
const groupedLabel = 'new transactions(?:,? fees and charges)?';
const asAt = '(?: as at ' + date + ')?';
const creditLabel = '(?:your |account )?credit limit';
const availableLabel = '(?:(?:your )?available to spend|(?:your )?available credit(?: to spend)?)' + asAt;
const estimateLabel = "(?:next month['’]s estimated interest|estimated interest(?: next month)?)\\??";
const minimumLabel = 'minimum payment(?: due|required| amount)?';
const dueLabel =
  'payment due(?: date| by)?|minimum payment due(?: date| by)?|payment to reach us by|to reach your account by';
const issuedLabel = 'statement date|date of statement|your credit card statement|account summary as at';
const balanceFields = [
  ['Previous balance', '(?:previous (?:statement )?balance|opening balance)' + asAt, 1, true],
  ['New spending', '(?:total )?purchases|new purchases|total spending', 1, true],
  ['Cash advances', '(?:total )?cash (?:advances|withdrawals)', 1, false],
  ['Balance transfers in', '(?:total )?balance transfers in', 1, false],
  ['Interest charged', 'interest charged(?: this (?:month|period))?|total interest(?: charged)?', 1, false],
  ['Fees charged', 'fees charged(?: this (?:month|period))?|total fees(?: charged)?', 1, false],
  ['Refunds', '(?:total )?refunds', -1, false],
  ['Payments received', '(?:total )?payments(?: received)?', -1, true],
  ['Statement balance', closingLabel, 1, true],
];

function findBalanceAmounts(pages, pattern, direction) {
  return find(pages, amountPattern(pattern), (m) => signedPence(m, direction)).map(({ value, page }) => ({
    page,
    pence: value,
  }));
}

function balanceBreakdown(pages, fields = balanceFields) {
  const rows = [];
  for (const [label, pattern, direction, required] of fields) {
    const matches = findBalanceAmounts(pages, pattern, direction);
    if (matches.length > 1 || (required && matches.length === 0)) return null;
    if (matches.length) rows.push({ label, ...matches[0] });
  }
  const closing = rows.at(-1);
  const calculated = rows.slice(0, -1).reduce((total, row) => total + row.pence, 0);
  if (
    !Number.isSafeInteger(calculated) ||
    !rows.every((row) => Number.isSafeInteger(row.pence)) ||
    calculated !== closing.pence
  )
    return null;
  return rows.map(({ label, page, pence }) => ({ label, page, value: pence / 100 }));
}

export function parseStatement(pages) {
  const wrappedAmount = new RegExp(
    '^(?:' +
      [
        ...balanceFields.map((field) => field[1]),
        groupedLabel,
        creditLabel,
        availableLabel,
        minimumLabel,
        estimateLabel,
      ].join('|') +
      ')\\s*[:–]?$',
    'i',
  );
  const amountOnly = new RegExp('^(?=.*£)' + money + '$', 'i');
  const wrappedDate = new RegExp('^(?:' + issuedLabel + '|' + dueLabel + ')\\s*[:–-]?$', 'i');
  const dateOnly = new RegExp('^' + date + '$', 'i');
  pages = pages.map((lines) =>
    lines.flatMap((line, index) => {
      const next = lines[index + 1] ?? '';
      if (
        (wrappedAmount.test(line) && amountOnly.test(next)) ||
        (wrappedDate.test(line) && dateOnly.test(next))
      ) {
        return [line, line + ' ' + next];
      }
      return [line];
    }),
  );
  const conflicts = [];
  const unique = (key, fields) => {
    if (fields.length > 1) conflicts.push(key);
    return fields.length === 1 ? fields[0] : null;
  };
  const amount = (key, labels) =>
    unique(
      key,
      find(pages, amountPattern(labels), (match) => {
        const value = signedPence(match);
        return value == null ? null : value / 100;
      }),
    );
  const dated = (key, labels) => {
    // Match only the summary date. Never retain the optional card suffix.
    const suffix = key === 'statementDate' ? '(?: for card number ending (?:[0-9X*]{4}))?' : '';
    return unique(
      key,
      find(
        pages,
        new RegExp('^(?:' + labels + ')\\s*[:–-]?\\s*(' + date + ')' + suffix + '$', 'i'),
        (m) => (statementDay(m[1]) ? m[1] : null),
        (value) => statementDay(value).getTime(),
      ),
    );
  };
  const metrics = {
    balance: amount('balance', closingLabel),
    creditLimit: amount('creditLimit', creditLabel),
    availableCredit: amount('availableCredit', availableLabel),
    estimatedInterest: amount('estimatedInterest', estimateLabel),
    interest: amount(
      'interest',
      'interest charged(?: this (?:month|period))?|total interest(?: charged)?|interest this (?:month|period)',
    ),
    fees: amount('fees', 'fees charged(?: this (?:month|period))?|total fees(?: charged)?'),
    minimum: amount('minimum', minimumLabel),
    due: dated('due', dueLabel),
    statementDate: dated('statementDate', issuedLabel),
    promoEnd: dated(
      'promoEnd',
      '(?:0%|promotional|promo)(?: interest)?(?: rate| offer)? (?:ends|end date|expiry date)|' +
        '(?:(?:balance transfers?|money transfers?|purchases?)\\s*[:–-]?\\s*)?' +
        '\\d{1,2}(?:\\.\\d{1,4})?\\s*%\\s*(?:(?:p\\.?a\\.?|apr|interest)\\s*)?(?:until|ends|expires)(?: on)?',
    ),
  };
  const rateLabels = {
    Purchases: 'purchase(?:s)?|(?:standard )?purchase interest rate',
    'Balance transfer': 'balance transfers?(?: and money transfers)?(?: interest rate)?',
    'Money transfer': 'money transfers?(?: interest rate)?',
    'Cash advances': 'cash(?: advances?| withdrawals?| transactions)(?: interest rate)?',
    'Default fees': 'default fees',
  };
  const percentage =
    '(\\d{1,2}(?:\\.\\d{1,4})?)\\s*%\\s*(?:p\\.?a\\.?|per annum|annual|a year|(a\\.?p\\.?r\\.?))';
  // Catch rates in columns or unfamiliar labels too. A quoted APR is for display only.
  let rateWarning = hasPromotion(pages) || pages.some((lines) =>
    /(?:\d\s*%\s*(?:a\.?p\.?r\b|p\.?m\b|per month\b|monthly\b)|\ba\.?p\.?r\.?\s*[:–-]?\s*\d+(?:\.\d+)?\s*%)/i.test(lines.join(' ')),
  );
  const rates = Object.entries(rateLabels).flatMap(([label, pattern]) => {
    const labelFirst = new RegExp(
      '^(?:' + pattern + ')\\s*[:–-]?\\s*' + percentage + '(?:\\s*\\((effective|simple) rate\\))?$',
      'i',
    );
    const rateHeading = new RegExp('^(?:' + pattern + ')\\s*[:–-]?$', 'i');
    const rateLine = new RegExp('^(?:' + pattern + ')\\b', 'i');
    const rateFirst = new RegExp(
      '^' +
        percentage +
        '(?:\\s*\\(variable\\))?\\s+for\\s+(?:' +
        pattern +
        ')(?:\\s*\\((effective|simple) rate\\))?$',
      'i',
    );
    const found = new Map();
    for (const [index, lines] of pages.entries()) {
      for (const [row, line] of lines.entries()) {
        const wrapped = rateHeading.test(line);
        const candidate = wrapped ? line + ' ' + (lines[row + 1] ?? '') : line;
        const next = lines[row + (wrapped ? 2 : 1)] ?? '';
        const full = /^\((effective|simple) rate\)$/i.test(next) ? candidate + ' ' + next : candidate;
        const match =
          rateFirst.exec(full) ||
          labelFirst.exec(full) ||
          rateFirst.exec(candidate) ||
          labelFirst.exec(candidate);
        if (!match) {
          if (label !== 'Default fees' && rateLine.test(candidate) && /\d\s*%/.test(candidate))
            rateWarning = true;
          continue;
        }
        const value = Number(match[1]);
        const basis = match[2] ? 'APR' : match[3]?.toLowerCase();
        const key = value + ':' + (basis ?? '');
        if (!found.has(key)) found.set(key, { label, value, page: index + 1, ...(basis && { basis }) });
      }
    }
    const explicit = new Set([...found.values()].filter((rate) => rate.basis).map((rate) => rate.value));
    const distinct = [...found.values()].filter((rate) => rate.basis || !explicit.has(rate.value));
    if (distinct.length > 1 && label !== 'Default fees' && !conflicts.includes('rates'))
      conflicts.push('rates');
    return distinct;
  });
  const opening = findBalanceAmounts(pages, balanceFields[0][1], 1);
  if (opening.length > 1) conflicts.push('opening');
  const closing = findBalanceAmounts(pages, balanceFields.at(-1)[1], 1);
  const matchesClosing =
    metrics.balance && closing.length === 1 && metrics.balance.value === closing[0].pence / 100;
  const balanceChange =
    opening.length === 1 &&
    matchesClosing &&
    Number.isSafeInteger(opening[0].pence) &&
    Number.isSafeInteger(closing[0].pence)
      ? (closing[0].pence - opening[0].pence) / 100
      : null;
  const payments = findBalanceAmounts(pages, balanceFields.at(-2)[1], -1);
  if (payments.length > 1) conflicts.push('payment');
  const payment =
    payments.length === 1 && Number.isSafeInteger(payments[0].pence)
      ? { value: Math.abs(payments[0].pence) / 100, page: payments[0].page }
      : null;
  metrics.previousBalance =
    opening.length === 1 ? { value: opening[0].pence / 100, page: opening[0].page } : null;
  metrics.paymentsReceived = payment;
  metrics.groupedCharges = amount('groupedCharges', groupedLabel);
  if (
    !metrics.availableCredit &&
    !conflicts.includes('availableCredit') &&
    metrics.creditLimit?.value > 0 &&
    metrics.balance
  ) {
    metrics.availableCredit = {
      value: Math.round((metrics.creditLimit.value - metrics.balance.value) * 100) / 100,
      derived: true,
    };
  }
  return {
    metrics,
    rates,
    ...(rateWarning && { rateWarning: true }),
    payment,
    conflicts,
    balanceChange,
    balanceBreakdown: matchesClosing
      ? (balanceBreakdown(pages) ??
        balanceBreakdown(pages, [
          balanceFields[0],
          ['New transactions, fees and charges', groupedLabel, 1, true],
          ...balanceFields.slice(-2),
        ]))
      : null,
  };
}
// Dates and rates alone cannot explain a balance. Reject unusable files before
// a Free check is counted or a Plus history write is attempted.
export function hasStatementFigures({ metrics }) {
  return Object.values(metrics).some((field) => Number.isFinite(field?.value) && !field.derived);
}

export function pageLines(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str?.trim() || !item.transform) continue;
    const [, , , , x, y] = item.transform;
    const row = rows.find((candidate) => Math.abs(candidate.y - y) < 2);
    if (row) row.items.push({ x, width: item.width || 0, text: item.str.trim() });
    else rows.push({ y, items: [{ x, width: item.width || 0, text: item.str.trim() }] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .flatMap(({ items }) => {
      items.sort((a, b) => a.x - b.x);
      const columns = [[]];
      items.forEach((item, index) => {
        const previous = items[index - 1];
        if (previous?.width && item.x - previous.x - previous.width >= 32) columns.push([]);
        columns.at(-1).push(item.text);
      });
      const clean = (parts) => parts.join(' ').replace(/\s+/g, ' ').trim();
      return [...new Set([clean(columns.flat()), ...columns.map(clean)])];
    });
}

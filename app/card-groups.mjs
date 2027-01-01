import { combine } from './history.mjs';
import { reviewMonths } from './import-months.mjs';

// Only look at explicitly labelled endings in the first page header. Never
// retain an account number, or infer an identity from the PDF's filename.
export function headerHints(lines) {
  const header = lines.slice(0, 24);
  const text = header.join(' ').normalize('NFKC');
  const pattern =
    /\b(?:card|account)(?:\s+(?:no\.?|number))?\s*[:#-]?\s*(?:(?:ending(?: in| with)?|ends in|last (?:four|4) digits)\s*:?\s*(?:[x*•·-]\s*)*|(?:\d{4,6}[ -]*)?(?:[x*•·-]\s*){4,})(\d{4})\b/gi;
  const endings = new Set([...text.matchAll(pattern)].map((m) => m[1]));
  // Only offer known demonstration nicknames. No arbitrary statement text
  // is sent to the account service as a suggested name.
  const alias = /FICTIONAL SAMPLE/i.test(text)
    ? header.map((line) => /^(Everyday|Holiday|Business)(?:$|\s+\d{1,2}\s)/.exec(line)?.[1]).find(Boolean)
    : undefined;
  return { ending: endings.size === 1 ? [...endings][0] : undefined, ambiguous: endings.size > 1, alias };
}

const provider = (item) => item.report.comparison.name;
const distinct = (items, get) => new Set(items.map(get).filter(Boolean));
function inconsistent(items) {
  return [provider, (i) => i.ending, (i) => i.alias].some((get) => distinct(items, get).size > 1);
}
function adjacent(a, b) {
  if (a.month > b.month) return adjacent(b, a);
  return (
    b.month === a.month + 1 &&
    a.balance !== 0 &&
    a.balance === b.previousBalance &&
    a.creditLimit > 0 &&
    a.creditLimit === b.creditLimit
  );
}
function compatible(rows, more) {
  try {
    combine(rows, more, true);
    return true;
  } catch {
    return false;
  }
}
function score(items, card) {
  const rows = items.map((i) => i.row);
  if (!compatible(card.rows, rows)) return 0;
  for (const row of rows) {
    const previous = card.rows.find((r) => r.month === row.month);
    if (previous && (row.balance !== 0 || row.previousBalance || row.paymentsReceived || row.spending))
      return 2;
  }
  return rows.some((r) => card.rows.some((s) => adjacent(r, s))) ? 1 : 0;
}

// Destinations are local card slots. Zero always requires a decision and
// -1 means leave out. Only approved, sanitised rows go to the server.
export function suggestCards(files, cards, preferred) {
  const hashes = new Set(),
    items = [],
    skipped = [];
  for (const item of files) {
    const hash = item.report?.comparison.textHash;
    if (item.error || (hash && hashes.has(hash))) {
      skipped.push({ name: item.name, note: item.error || 'Duplicate PDF' });
      continue;
    }
    if (hash) hashes.add(hash);
    items.push(item);
  }
  items.sort(
    (a, b) =>
      b.row.month - a.row.month || b.row.creditLimit - a.row.creditLimit || b.row.balance - a.row.balance,
  );
  const groups = new Set(),
    owner = new Map();
  for (const item of items) {
    const group = [item];
    groups.add(group);
    owner.set(item, group);
  }
  function join(a, b) {
    const left = owner.get(a),
      right = owner.get(b);
    if (left === right) return;
    const both = [...left, ...right];
    if (
      inconsistent(both) ||
      distinct(both, (i) => i.row.month).size !== both.length ||
      !compatible(
        [],
        both.map((i) => i.row),
      )
    )
      return;
    for (const item of right) owner.set(item, left);
    left.push(...right);
    groups.delete(right);
  }
  const identifiable = items.filter((i) => !i.ambiguous);
  // A provider and labelled ending can bridge missing months. A collision
  // in a month prevents treating the ending as a unique identifier.
  const identities = new Map(),
    collisions = new Set();
  for (const i of identifiable)
    if (i.ending && provider(i)) {
      const key = provider(i) + '/' + i.ending;
      if (!identities.has(key)) identities.set(key, []);
      identities.get(key).push(i);
    }
  for (const members of identities.values()) {
    if (
      distinct(members, (i) => i.row.month).size !== members.length ||
      !compatible(
        [],
        members.map((i) => i.row),
      )
    ) {
      for (const item of members) collisions.add(item);
      continue;
    }
    for (const i of members.slice(1)) join(members[0], i);
  }
  // Require a unique match in both directions. Shared providers, zero
  // balances and credit limits on their own are not identifying evidence.
  const neighbours = (i, offset) =>
    identifiable.filter(
      (j) => j.row.month === i.row.month + offset && adjacent(i.row, j.row) && !inconsistent([i, j]),
    );
  for (const item of identifiable) {
    const next = neighbours(item, 1);
    if (next.length === 1 && neighbours(next[0], -1).length === 1) join(item, next[0]);
  }

  const targets = new Map(),
    names = {},
    taken = new Set(cards.map((c) => c.id));
  const proposals = [...groups].map((group) => {
    const scores = cards.map((c) => score(group, c)),
      best = Math.max(0, ...scores);
    const matches = cards.filter((_, i) => best && scores[i] === best);
    return { group, best, matches };
  });
  for (const { group, best, matches } of proposals) {
    let id = 0;
    const alias = group.find((i) => i.alias)?.alias;
    if (group.some((i) => i.ambiguous || collisions.has(i))) {
      for (const item of group) targets.set(item, 0);
      continue;
    }
    if (
      matches.length === 1 &&
      !proposals.some((p) => p.group !== group && p.best >= best && p.matches.includes(matches[0]))
    ) {
      id = matches[0].id;
    } else if (!best && groups.size === 1 && preferred) {
      id = preferred;
    } else if (
      !best &&
      (group.length > 1 || (group[0].ending && provider(group[0]))) &&
      cards.every((c) =>
        group.some((i) => c.rows.some((r) => r.month === i.row.month && r.balance !== i.row.balance)),
      )
    ) {
      for (let n = 1; n <= 20; n++)
        if (!taken.has(n)) {
          id = n;
          taken.add(n);
          break;
        }
      if (
        id &&
        alias &&
        !cards.some((c) => c.name?.toLowerCase() === alias.toLowerCase()) &&
        !Object.values(names).includes(alias)
      )
        names[id] = alias;
    }
    if (preferred && groups.size === 1 && id !== preferred) id = 0;
    for (const item of group) targets.set(item, id);
  }
  return { items, skipped, targets, names, bundles: [...groups].filter((g) => g.length > 1) };
}

export function reviewCards(draft, cards, preferred, bank) {
  const { items, skipped, targets, names } = draft;
  const grouped = new Map(),
    changes = [],
    reports = new Map();
  for (const item of items) {
    const id = targets.get(item);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(item);
  }
  const groups = [];
  let count = 0,
    issue = '';
  const bundles = draft.bundles
    .map((group) => group.filter((item) => !targets.get(item)))
    .filter((g) => g.length > 1);
  const usedNames = new Set(cards.map((c) => c.name?.toLowerCase()).filter(Boolean));
  for (const [id, entries] of [...grouped].sort(([a], [b]) => (a < 0 ? 21 : a) - (b < 0 ? 21 : b))) {
    const saved = cards.find((c) => c.id === id);
    const review =
      id > 0
        ? reviewMonths(entries, saved?.rows, new Set(), id === preferred ? bank : null)
        : { rows: [], list: entries };
    const { rows, list } = review;
    const name = names[id]?.trim();
    let error = review.issue;
    if (id === 0) error = 'Choose a card for each unmatched PDF or leave it out.';
    if (id > 0 && inconsistent(entries)) error = 'These PDFs show different cards. Move one to another card.';
    if (id > 0 && list.some((i) => i.row && !i.checked && !i.matched))
      error = 'Saved figures differ. Move the PDF or leave it out.';
    if (id > 0 && !saved && name) {
      if (usedNames.has(name.toLowerCase())) error = 'Choose a different nickname for each card.';
      usedNames.add(name.toLowerCase());
    }
    if (error) issue ||= error;
    groups.push({ id, entries, list, saved, error, added: rows.length });
    if (rows.length) {
      count += rows.length;
      changes.push({ card: id, rows, ...(!saved && name ? { name } : {}) });
    }
    if (id > 0)
      reports.set(
        id,
        new Map(list.filter((i) => i.checked || i.matched).map((i) => [i.row.month, i.report])),
      );
  }
  return {
    groups,
    changes,
    bundles,
    issue,
    count,
    reports,
    omitted: items.length + skipped.length - count - (grouped.get(0)?.length || 0),
  };
}

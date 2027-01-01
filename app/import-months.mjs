import { combine, monthLabel, summarise } from './history.mjs';

// Only the selected monthly rows cross the account API boundary.
export async function readMonth(file, readPDF, progress, headerHints) {
  const name = file.name;
  try {
    let hints;
    const report = await readPDF(file, progress, [], (lines) => {
      hints = headerHints?.(lines);
    });
    const row = summarise(report);
    if (!row) return { name, error: 'Check the date and balance.' };
    if (report.conflicts.length) return { name, error: 'Conflicting figures. Check this PDF separately.' };
    return { name, row: combine([], [row])[0], report, ...hints };
  } catch (e) {
    return {
      name,
      error: /^(Choose |This file |No statement |We couldn’t find)/.test(e.message)
        ? e.message
        : 'Couldn’t read this PDF. Check it separately.',
    };
  }
}

export function reviewMonths(items, saved = [], excluded = new Set(), provider) {
  const existing = new Map(saved.map((row) => [row.month, row]));
  const selected = [],
    seen = new Map(),
    banks = new Set(provider ? [provider] : []);
  const list = items.map((item) => {
    const { row, report } = item;
    if (item.error) return { ...item, note: item.error };
    const previous = existing.get(row.month);
    if (previous) {
      try {
        combine([previous], [row], true);
        const note =
          row.rateCheck && (!previous.rateCheck || previous.planType !== row.planType)
            ? 'Already saved. Open this PDF on its own to update the rate check.'
            : 'Already saved';
        return { ...item, note, matched: true };
      } catch {
        return { ...item, note: 'Different figures already saved' };
      }
    }
    if (excluded.has(item)) return { ...item, selectable: true, checked: false };
    const prior = seen.get(row.month);
    if (prior && prior.report.comparison.textHash === report.comparison.textHash)
      return { ...item, note: 'Duplicate PDF' };
    seen.set(row.month, item);
    if (report.comparison.name) banks.add(report.comparison.name);
    selected.push(item);
    return { ...item, selectable: true, checked: true };
  });
  const rows = selected.map((i) => i.row);
  let issue = '';
  if (banks.size > 1) issue = 'Different card providers found. Select statements from just one card.';
  else if (seen.size !== rows.length) {
    const duplicate = rows.find((r, i) => rows.some((s, j) => j < i && s.month === r.month));
    issue = 'Select just one statement for ' + monthLabel(duplicate.month) + '.';
  } else if (saved.length + rows.length > 600) issue = 'This card can hold up to 600 months.';
  else {
    try {
      combine(saved, rows);
    } catch (e) {
      issue = e.message;
    }
  }
  return { list, rows, issue };
}

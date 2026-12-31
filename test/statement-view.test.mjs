import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statementView, balanceSteps } from '../app/statement-view.mjs';
import { cards } from '../app/portfolio.mjs';
import { example } from '../app/sample.mjs';

test('one-statement visuals agree with the PDF parser, including refunds', () => {
  const r = statementView(example);
  assert.equal(r.spent, 570.6);
  assert.equal(r.charges, 29.4);
  assert.equal(r.paid, 350);
  assert.deepEqual(
    balanceSteps(r).map((x) => x.value),
    [2150, 600, -350, 2400],
  );
  for (const card of cards)
    for (const row of card) {
      const steps = balanceSteps(row);
      assert.equal(Math.round(steps[1].value * 100), Math.round((row.spent + row.charges) * 100));
      assert.equal(steps[0].to, steps[1].from);
      assert.equal(steps[1].to, steps[2].from);
      assert.equal(steps[2].to, steps[3].to);
    }
});
test('missing, grouped or conflicting figures leave the detailed report in place', () => {
  assert.equal(statementView({ ...example, balanceBreakdown: null }), null);
  assert.equal(statementView({ ...example, conflicts: ['interest'] }), null);
  assert.equal(statementView({ ...example, metrics: { ...example.metrics, interest: null } }), null);
  assert.equal(
    statementView({
      ...example,
      balanceBreakdown: example.balanceBreakdown.filter((x) => x.label !== 'New spending'),
    }),
    null,
  );
});

import { parseStatement } from '../public/parser.mjs';
export const example = parseStatement([
  [
    'Statement date 31 December 2026',
    'Previous balance £2,150.00',
    'Total purchases £595.60',
    'Refunds £25.00 CR',
    'Payments received £350.00 CR',
    'Statement balance £2,400.00',
    'Credit limit £5,000.00',
    'Available credit £2,600.00',
    'Interest charged £29.40',
    'Fees charged £0.00',
    'Minimum payment £62.00',
    'Payment due date 25 January 2027',
  ],
  ['Purchases 24.9% p.a.'],
]);

export const secondExample = parseStatement([
  [
    'Statement date 31 December 2026',
    'Statement balance £780.00',
    'Minimum payment £25.00',
    'Payment due date 25 January 2027',
    'Purchases 15.9% p.a.',
  ],
]);

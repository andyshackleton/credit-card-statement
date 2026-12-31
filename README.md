# Statement Check

A Next.js App Router site for understanding UK credit card statements and comparing repayments. The statement PDF is processed in the browser. The app needs no API keys or database.

## Development

Use Node.js 20.9 or newer. Run `npm ci`, then `npm run dev`. Open http://localhost:3000 and select **Try a sample**. Use `node --test` for the regression suite and `npm run build` followed by `npm start` for a production build.

## Structure

- The React interface and local Arc UI components live in `app/`. The 02A SVG wordmark and icon are in `public/`.
- `app/reader.js` loads the existing PDF.js reader and worker only when a file is selected. Keep the worker and library versions paired.
- The report and standalone tools share the statement parser, payoff model and card comparison modules under `public/`. The nine guide URLs and their calculators remain static.
- Export only the first statement’s recognised figures. Never add PDF contents or duplicate detection hashes to logs, storage or analytics.

## Preview checks

1. Try a sample on desktop and mobile. Check the How it works dialog, collapse and restore the mobile menu, and switch between Statement and Repayments.
2. Check a supported text-based PDF against its page references. Look for minimum payment, dates, balance movements, credit usage, interest and rates. Verify any conflicting figures are flagged.
3. Test the 12-month purchase example, monthly payment slider, full range and time-to-clear mode. Compare multiple cards, change the budget, try a duplicate and remove a card.
4. Review print output, CSV and JSON. Close the report and check that refreshing starts a new session.
5. Check the guides, purchase planner, rate change calculator and return links. Use synthetic or redacted PDFs when reporting problems.

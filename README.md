# Statement Check

A Next.js App Router site for understanding UK credit card statements and comparing repayments. The statement PDF is processed in the browser. Real checks require a verified email. Fictional demos and guides remain available without signing in.

## Development

Use Node.js 20.9 or newer. Run `npm ci`, then `npm run dev`. Open http://localhost:3000 and select **See an example**. Use `node --test` for the regression suite and `npm run build` followed by `npm start` for a production build.

## Structure

- The React interface and local Arc UI components live in `app/`. The 02A SVG wordmark and icon are in `public/`.
- `app/reader.js` loads the existing PDF.js reader and worker only when a file is selected. Keep the worker and library versions paired.
- The report and standalone tools share the statement parser, payoff model and card comparison modules under `public/`. The nine guide URLs and their calculators remain static.
- Export only the first statement’s recognised figures. Never log PDFs, parsed text, raw fingerprints, email addresses, verification codes or cookies.

## Preview checks

1. Try a sample on desktop and mobile. Check the How it works dialog, collapse and restore the mobile menu, and switch between Statement and Repayments.
2. Check a supported text-based PDF against its page references. Look for minimum payment, dates, balance movements, credit usage, interest and rates. Verify any conflicting figures are flagged.
3. Test the 12-month purchase example, monthly payment slider, full range and time-to-clear mode. Compare multiple cards, change the budget, try a duplicate and remove a card.
4. Review print output, CSV and JSON. Close the report and check that refreshing closes the report while preserving Plus history.
5. Check the guides, purchase planner, rate change calculator and return links. Use synthetic or redacted PDFs when reporting problems.

## Protected preview only

Configure secrets exclusively for the preview branch. Production account endpoints are disabled. No checkout or subscription operations are included.

- Create a separate non-owner login named `sc_preview_app` with no inherited privileges, no bypass of row-level security and no membership in other app roles. Set a short statement timeout. Apply `db/statement_preview.sql` as the schema owner. Verify the app role cannot read other schemas or create objects. Supply a server-only `SC_DATABASE_URL` for that restricted login. Use the direct project URL with a verified London transaction pooler hostname in `SC_POOLER_HOST` for shared hosting. TLS certificate verification is mandatory except for local 127.0.0.1 tests.
- Set `SC_ID_KEY` and `SC_VAULT_KEY` to independent random 32-byte hex secrets outside the database. Maintain recoverable copies under controlled access. Losing the former disconnects accounts, losing the latter makes history unrecoverable. Plan a migration before rotating either.
- Use a separate, domain-restricted sending-only `RESEND_API_KEY` in the protected preview. Setting `NEXT_PUBLIC_SC_PREVIEW_SENDER=hello@yotion.co.uk` chooses that sender in the email and sign-in form. When the Statement Check domain is ready, remove the flag, set a sending-only key for creditcardstatement.co.uk and redeploy. The default sender is hello@creditcardstatement.co.uk. A sign-in code is valid for 10 minutes and five attempts, bound to a browser challenge. Sessions expire after 12 hours. The readiness GET at `/api/account` reports database connectivity and presence of an email key. Verify actual delivery separately.
- `SC_PLUS_PREVIEW=1` allows verified preview users to opt into Plus without paying. Do not reuse this as a production entitlement. Demo accounts are entirely separate.
- Free stores a keyed email identifier, a monthly count through keyed repeat markers, and sign-in controls. No raw email address is stored in these tables. Three distinct checks reset on the UK calendar month. Client-side parsing makes this a usage limit in the normal app flow, not a security boundary against modified clients.
- Plus stores a versioned, authenticated AES-256-GCM ciphertext bound to the account ID and revision. The server can decrypt it. Only integer month and monetary summaries and optional payment amounts are retained for numeric card slots. Card selection is explicit because card numbers are never used for matching. Remove a saved card in My account. Backup files are optional. Decide retention, key recovery, audit, account deletion and production access policies before launch.
- For the database tests set `SC_TEST_URL` to a disposable local PostgreSQL database at 127.0.0.1 using the application role after applying the schema. Run `node --test`. The integration fixture substitutes a local inbox and skips when the variable is absent.

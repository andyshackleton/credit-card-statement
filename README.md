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
4. Review print output, CSV and JSON. On Free, set a payment, close the report and reopen it twice. Check that the payment stays set, uploads and allowance stay unchanged and no code is sent. Clear the report and check that resuming is unavailable. Repeat with refresh and sign-out. Plus history should survive refresh.
5. Check the guides, purchase planner, rate change calculator and return links. Use synthetic or redacted PDFs when reporting problems.

## Protected preview only

Configure secrets exclusively for the preview branch. Production account endpoints are disabled. No checkout or subscription operations are included.

- Create the dedicated role `sc_preview_app` with NOLOGIN, NOINHERIT, NOBYPASSRLS, no elevated privileges and no membership in other app roles. As the schema owner with permission to administer that role, apply `db/statement_preview.sql` followed by `db/statement_preview_https.sql`, `db/statement_preview_remember.sql` and `db/statement_preview_uploads.sql`, each in a transaction on PostgreSQL 17. The second migration revokes the old login. Keep `statement_preview` out of the exposed schemas. Check role permissions after changes to shared database grants.
- On `preview/statement-check-02a` set server-only `SC_SUPABASE_URL` to the Keroo HTTPS project URL and `SC_PUBLISHABLE_KEY` to its publishable key. The server calls only `public.statement_check_preview_v1`. The private routine checks an independent server credential and looks up the member from the active session. Do not give the app a database password, service role or shared signing secret.
- Generate 32 random bytes as 64 lowercase hex characters for the sensitive branch variable `SC_GATEWAY_KEY`. Store only the 32-byte SHA-256 digest of that UTF-8 string in the singleton `statement_preview.gateway_key.digest`. Never log the custom header or pass it to a client. To rotate, replace the digest and redeploy with a fresh credential. Account requests fail closed during the change. Check that `GET /api/account` reports history ready. This tests both a successful request and rejection without the server credential.
- Set `SC_ID_KEY` and `SC_VAULT_KEY` to independent random 32-byte hex secrets outside the database. Maintain recoverable copies under controlled access. Losing the former disconnects accounts, losing the latter makes history unrecoverable. Plan a migration before rotating either.
- Use a separate, domain-restricted sending-only `RESEND_API_KEY` in the protected preview. Setting `NEXT_PUBLIC_SC_PREVIEW_SENDER=hello@yotion.co.uk` chooses that sender in the email and sign-in form. When the Statement Check domain is ready, remove the flag, set a sending-only key for creditcardstatement.co.uk and redeploy. The default sender is hello@creditcardstatement.co.uk.
- Each visit begins signed out. New email addresses receive a single-use verification link, while known addresses receive an eight-digit code. Both expire after ten minutes with a five-attempt limit. The response does not reveal membership. Use the stable branch URL or the deployment URL so the verification link can return to the same origin. The link tab relays a fragment to the requesting tab through BroadcastChannel. If the email opens elsewhere, paste the link in the requesting tab. Keep link tracking disabled. Only the requesting tab has the email and the matching browser challenge.
- A session uses a Secure, HttpOnly, SameSite=Strict host cookie with a separate in-memory guard. Refreshing or closing the page loses the guard. The server enforces a 12-hour maximum and rotates the token on upgrade. No automatic sign-in or remembered device. Plus keeps its encrypted history.
- Reopening the last Free report in the same tab checks the active session and restores the parsed figures and calculator inputs from memory. This does not upload, email, increment counters or retain a PDF. Clear the report, refresh, close the tab, sign out or verify a new upload to discard it. Each successful Free upload requires fresh proof for that upload, including repeats. A plain sign-in grants no checks. After verification the server grants ten minutes to process one PDF. Failed parsing uses no allowance. Successful reports increment the monthly uploads count. Only distinct markers use the three checks. A denied fourth statement consumes the proof without changing either count. The current month resets at midnight in London. Hourly email limits still apply.
- The readiness GET at `/api/account` reports database connectivity and presence of an email key. Verify actual delivery separately.
- `SC_PLUS_PREVIEW=1` allows verified preview users to opt into Plus without paying. Do not reuse this as a production entitlement. Demo accounts are entirely separate.
- Free stores a keyed email identifier, a monthly count through keyed repeat markers, and sign-in controls. No raw email address is stored in these tables. Three distinct checks reset on the UK calendar month. Client-side parsing makes this a usage limit in the normal app flow, not a security boundary against modified clients.
- Plus stores a versioned, authenticated AES-256-GCM ciphertext bound to the account ID and revision. The server can decrypt it. Each numeric card slot holds a month key, monetary summaries in pence (including the credit limit when available), an optional annual purchase rate in ten-thousandths of a percentage point and its basis code, and an optional saved payment. Older summaries can receive missing fields when a matching statement is reopened. Card selection is explicit because card numbers are never used for matching. Remove a saved card in My account. Backup files are optional. Decide retention, key recovery, audit, account deletion and production access policies before launch.
- To run the integration tests, initialise a disposable PostgreSQL 17 database on 127.0.0.1 with the roles anon, authenticated and service_role, apply all four migrations and provision an independent local verifier as above. Use its test-only `SC_GATEWAY_KEY`, `SC_PUBLISHABLE_KEY=sb_publishable_fixture` and a local owner connection in `SC_TEST_URL` with permission to SET ROLE anon. Run `node --test test/*.test.mjs`. The fixture simulates the HTTP transport and inbox, and skips the database test when the local URL is absent. Never use hosted credentials for these tests.

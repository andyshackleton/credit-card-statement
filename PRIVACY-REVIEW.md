# Statement Check preview privacy review

31 December 2026 · Engineering review of the preview branch and the restricted London schema

**Release decision** — Continue testing with fictional data. Resolve account erasure, retention and the customer privacy notice before inviting people to use real statements. This review covers implementation and read-only database checks. It does not certify compliance, provider controls, backup expiry or production configuration.

## What survives a visit?

| Area | Data and access | What clears it today |
| --- | --- | --- |
| PDF and Free report | PDF content and parsed figures stay in the browser. The latest Free report and draft can reopen in the same tab. | Clear from this tab, replacement, reload, sign-out or visit expiry. Closing a report alone keeps it available. |
| Identity and verification | A keyed email identifier links visits. Verification uses the address for delivery. Keyed email and network identifiers limit requests. Treat linkable identifiers as personal data. | A challenge lasts up to 10 minutes with five attempts. Expired challenges, throttles and sessions are swept on new sign-in requests. Inactive member records have no expiry. |
| Session | A temporary HttpOnly cookie and in-memory guard identify the visit. A server-side record enforces a 12-hour limit. | Online sign-out revokes the session. Offline sign-out drops local access immediately and warns that revocation is unconfirmed. A suspended tab checks the deadline on return. Other open devices have separate visits. |
| Free allowance | The server receives a statement text fingerprint. The database holds a keyed marker and monthly usage against the member. | The allowance resets by UK calendar month. The next successful Free check replaces the old month. An inactive account can retain that record indefinitely. |
| Plus | The server can decrypt the versioned AES-256-GCM history, bound to its owner and revision. It includes monthly figures, dates, limits, rates, nicknames, scenarios, targets and settings. The app excludes PDF files, card numbers and transaction lists from history. | Removing a card removes its saved history, plan and pending reminders. Other cards and the member remain. No inactivity expiry is implemented. |
| Email reminders | Opt-in saves the encrypted address in history and encrypted delivery content in the queue. Owner and scheduling metadata remain queryable. Resend handles delivery, including the date and card reference. | Disabling the last reminder removes the address from active history and cancels pending items. Delivery clears the payload. The worker removes past unsent items and sent records older than 100 days when it runs. A paused worker leaves these rows in place. |
| External copies | Downloaded CSV and JSON files are plaintext. Users may also have calendar entries and emails. | App actions cannot recall these copies. Provider logs and backups require separate controls. |

## Checks and limits

- Inspected the preview schema, grants and aggregate expiry counts without reading customer records or changing the shared database. All eight tables had row-level security enabled. The standard anonymous, authenticated and service API roles had no direct schema or table access. A public RPC remains callable by the anonymous role and delegates to a credential-checked private function. This gateway and the server keys are part of the trust boundary.
- The runtime role cannot log in, bypass row-level security, create schema objects or delete member rows directly. Access through the application still depends on its session and ownership checks. Keep the runtime role narrowly scoped.
- No expired rows were counted in the checked categories at inspection. A point-in-time count cannot establish scheduled cleanup. No automatic inactivity tracking was found.
- Reproduced the offline sign-out issue locally with fictional data. Tested the correction with a disposable database and simulated email, plus mobile-sized Chromium checks for both tiers. Real email delivery, physical iPhone testing and provider backup restoration remain unverified.

## Before production

1. **Account erasure.** Provide a working contact route and a confirmed, recently authenticated deletion flow. Revoke all visits and outstanding challenges. Cancel queued sends and handle in-flight delivery. Remove history, usage, member and delivery records together. Document any justified exceptions for abuse prevention. Verify isolation with two fictional accounts and test retries, concurrent writes and restoration from backup.
2. **Retention.** Decide and document a justified period per category, including inactive accounts and processor logs. Add the necessary activity timestamps. Run cleanup independently of new logins and email delivery. Monitor counts and failures without logging personal data. Verify the backup window and how deleted accounts stay unavailable after a restore.
3. **Transparency.** Complete the customer notice with controller and contact details, purposes and lawful bases, recipients, transfers where applicable, retention, rights and a complaint route. Verify provider arrangements, including mail delivery, before enabling them. The in-app summary describes current behaviour only.

## Repeat the browser checks

With Node dependencies installed, run `npm run build`, then `npm run start -- -H 127.0.0.1 -p 3501`. In a second terminal with Python Playwright and Chromium installed, run `python3 test/visit-privacy.py`. Set `CHROMIUM_PATH` if using a system browser. The test intercepts the account API locally and blocks external requests. It covers offline sign-out, timer expiry and return from a suspended tab for Free and Plus.

## References

- [ICO storage limitation](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/)
- [ICO right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [ICO right to be informed](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/)
- [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)

# Statement Check preview privacy review

31 December 2026 · Engineering review and account controls update for the restricted London preview

**Release decision** — Continue testing with fictional data. Verify email delivery, schedule retention cleanup, document provider retention and complete the customer privacy notice before inviting people to use real statements. This review covers implementation and read-only database checks. It does not certify compliance, provider controls, backup expiry or production configuration.

## What survives a visit?

| Area | Data and access | What clears it today |
| --- | --- | --- |
| PDF and Free report | PDF content and parsed figures stay in the browser. The latest Free report and draft can reopen in the same tab. | Clear from this tab, replacement, reload, sign-out or visit expiry. Closing a report alone keeps it available. |
| Identity and verification | A keyed email identifier links visits. Verification uses the address for delivery. Keyed email and network identifiers limit requests. Treat linkable identifiers as personal data. | A challenge lasts up to 10 minutes with five attempts. Expired challenges, throttles and sessions are swept on new sign-in requests. Both plans expire after 12 calendar months without a verified sign-in. See the cleanup limits below. |
| Session | A temporary HttpOnly cookie and in-memory guard identify the visit. A server-side record enforces a 12-hour limit. | Online sign-out revokes the session. Offline sign-out drops local access immediately and warns that revocation is unconfirmed. A suspended tab checks the deadline on return. Other open devices have separate visits. |
| Free allowance | The server receives a statement text fingerprint. The database holds a keyed marker and monthly usage against the member. | The allowance resets by UK calendar month. The next successful Free check replaces the old month. A dormant record remains until replacement, cleanup or account deletion. |
| Plus | The server can decrypt the versioned AES-256-GCM history, bound to its owner and revision. It includes monthly figures, dates, limits, rates, nicknames, scenarios, targets and settings. The app excludes PDF files, card numbers and transaction lists from history. | Removing a card removes its saved history, plan and pending reminders. Other cards and the member remain. Account deletion removes the entire vault. |
| Email reminders | Opt-in saves the encrypted address in history and encrypted delivery content in the queue. Owner and scheduling metadata remain queryable. Resend handles delivery, including the date and card reference. | Disabling the last reminder removes the address from active history and cancels pending items. Delivery clears the payload. The worker removes past unsent items and sent records older than 100 days when it runs. A paused worker leaves these rows in place. |
| External copies | Downloaded CSV and JSON files are plaintext. Users may also have calendar entries and emails. | App actions cannot recall these copies. Provider logs and backups require separate controls. |

## Checks and limits

- Inspected the preview schema, grants and aggregate expiry counts without reading customer records during the initial read-only review. The subsequent migration added preview-only controls and no scheduled job. All eight tables had row-level security enabled. The standard anonymous, authenticated and service API roles had no direct schema or table access. A public RPC remains callable by the anonymous role and delegates to a credential-checked private function. This gateway and the server keys are part of the trust boundary.
- The runtime role cannot log in, bypass row-level security or create schema objects. Its member delete policy requires both the address and the owner ID in the same transaction. Access through the application still depends on its session and ownership checks. Keep the runtime role narrowly scoped.
- No expired rows were counted in the checked categories at inspection. A point-in-time count cannot establish scheduled cleanup. The controls migration added a last verified sign-in timestamp and session cascade. No hosted accounts were present at migration.
- Reproduced the offline sign-out issue locally with fictional data. Tested the correction with a disposable database and simulated email, plus mobile-sized Chromium checks for both tiers. Real email delivery, physical iPhone testing and provider backup restoration remain unverified.

## My account → Your data

- The account copy is an unencrypted JSON file. It includes plan, verified sign-in time, inactivity deadline and any recorded Free usage totals. Plus adds saved statements in GBP, due dates, rates, nicknames, scenarios, reminder settings, saved reminder address and delivery dates. It excludes credentials, internal IDs, abuse controls, statement markers and local-only reports. Files remain on the receiving device.
- Deletion requires typing DELETE and a session verified within ten minutes. The server uses the session owner and guard. The membership, all sessions, outstanding challenge, usage, vault and reminder records disappear in one transaction. Request throttles expire independently within an hour. Deletion does not recall external files, messages already handed to the provider or calendar events. Another open device may display its previous screen until it refreshes or its visit ends. Its server session is revoked.
- Both plans use a 12-calendar-month period from the last successful verification in Europe/London. This gives monthly users time to return across an annual cycle. A status check, reminder, export or failed verification cannot extend it. Pre-existing accounts without a timestamp would receive a full grace period from migration.
- **Scheduled cleanup is off by request.** After expiry, the next successful verification atomically deletes the old account and creates an empty Free account before returning data. Without a return visit or operator cleanup, expired rows can remain in storage indefinitely. Revisit the policy before offering paid subscriptions.

## Prepared daily cleanup

The operator-only function `statement_preview.cleanup_inactive()` is installed. No shared extension was enabled. After separate approval, prepare the scheduler as the database operator and review the count of eligible members and backup policy before activating the following job. This example is intentionally outside the migrations.

```sql
select count(*) from statement_preview.members
where statement_preview.deadline(last_verified_at) <= now();

-- Only after approval and availability of pg_cron
-- select cron.schedule('statement-preview-daily-retention', '17 3 * * *',
--   'select statement_preview.cleanup_inactive()');
```

The job rechecks each deadline under a transaction lock. It also clears expired verification, session and throttle rows, earlier months’ Free limits, past unsent reminders and sent delivery records older than 100 days. Only aggregate counts should be monitored. Test the job on a disposable database with `test/data-controls.test.mjs`. Never run the test suite against Keroo.

## Before production

1. **Erasure.** Provide a contact route for people unable to sign in. Test delivery already in flight, backup restoration and the process preventing deleted accounts from returning. Verify the provider backup window and document any exceptions.
2. **Retention.** Approve operational cleanup, monitor failures, and review the periods for subscriptions, provider logs and backups. Update the in-app description when automatic cleanup is actually running.
3. **Transparency.** Complete the customer notice with controller and contact details, purposes and lawful bases, recipients, transfers where applicable, retention, rights and a complaint route. Verify provider arrangements, including mail delivery, before enabling them. The in-app summary describes current behaviour only.

## Repeat the browser checks

With Node dependencies installed, run `npm run build`, then `npm run start -- -H 127.0.0.1 -p 3501`. In a second terminal with Python Playwright and Chromium installed, run `python3 test/visit-privacy.py`. Set `CHROMIUM_PATH` if using a system browser. The test intercepts the account API locally and blocks external requests. It covers offline sign-out, timer expiry and return from a suspended tab for Free and Plus. It also verifies fictional exports and simulated deletion without account API access.

## References

- [ICO storage limitation](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/)
- [ICO right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [ICO right to be informed](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/)
- [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)

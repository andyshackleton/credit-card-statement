import { ShieldCheck } from 'lucide-react';

const sections = [
  [
    'Your visit and sign-in',
    'Each visit starts signed out. Resend delivers verification emails. We use a keyed identifier based on your address to recognise your account. We use short-lived identifiers based on your email and network address to limit repeated requests.',
    'A temporary cookie and this tab keep your visit active for up to 12 hours. Signing out clears the report from this tab. Refreshing or closing the tab also ends local access. Expired verification and session records are cleared when another sign-in starts.',
  ],
  [
    'Free checks',
    'We read the PDF in your browser. To recognise repeat checks we send a digital fingerprint of the statement to our server. We store a keyed marker and your upload count, without your balances or transactions.',
    'Your allowance resets each calendar month in the UK. The previous month’s record stays until your next successful Free check replaces it. You can reopen your most recent report in this tab during the same visit, or choose Clear from this tab to forget it.',
  ],
  [
    'Plus history',
    'We save monthly figures, statement and payment dates, minimums, credit limits and rate details, plus any nicknames, payment scenarios, targets and reminder settings you choose. We don’t save your PDFs, transaction lists or card numbers.',
    'Our server encrypts your history before storing it in London and can decrypt it when you use the service. Open My account to remove a card, its saved figures and its reminders. This leaves your account in place.',
  ],
  [
    'Payment reminders',
    'Email reminders are optional. When enabled, we store your verified address encrypted. Resend receives your address and the reminder, including the card’s reference number and payment date. We leave out balances and card nicknames.',
    'Turning off the last email reminder removes the address from your active history and cancels pending emails. The queue records scheduled dates. After sending, we clear the message and keep a delivery record to prevent repeats. The reminder job removes these records after 100 days when it runs.',
  ],
  [
    'Removing your information',
    'Open My account and choose Your data to download a copy or permanently delete your account. Deletion removes saved figures, usage, sign-ins and pending reminders. Short-term request limits expire within an hour. Provider backups may persist separately.',
    'Free and Plus accounts expire 12 months after the last verified sign-in. Once expired, your old data is deleted when you next verify your email. Daily cleanup is paused in preview, so records can remain stored beyond that date.',
    'CSV and JSON downloads are unencrypted. Files you download, emails you receive and reminders you add to your calendar remain under your control. Remove those separately, especially on a shared device.',
  ],
];

export function PrivacyDetails() {
  return (
    <>
      <div className="eyebrow">
        <ShieldCheck />
        Privacy · Preview
      </div>
      <h2 id="title">Your PDF stays on your device.</h2>
      <p>Free keeps your report in this tab. Plus saves encrypted figures so you can return to them later.</p>
      <div className="privacyDetails">
        {sections.map(([heading, ...paragraphs]) => (
          <details key={heading} name="privacy">
            <summary>{heading}</summary>
            {paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </details>
        ))}
      </div>
    </>
  );
}

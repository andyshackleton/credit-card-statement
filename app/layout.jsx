export const metadata = {
  title: 'Free UK Credit Card Statement Checker | Statement Check',
  description:
    'Check a UK credit card statement PDF for interest, fees and balance changes. Compare repayment estimates for free, with your PDF kept on your device.',
  alternates: { canonical: 'https://creditcardstatement.co.uk/' },
  icons: { icon: '/mark-02a.svg' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}

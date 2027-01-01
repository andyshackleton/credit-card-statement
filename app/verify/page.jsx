'use client';
import { useEffect } from 'react';
import '../arc/foundation.css';
import '../style.css';
import '../member.css';

// Old emails can still point here. Discard the fragment without reading or relaying it.
export default function PreviousVerification() {
  useEffect(() => {
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return (
    <main className="wrap authPreview verificationPage">
      <img src="/statement-check-02a.svg" alt="Statement Check" width="220" />
      <h1>We now use email codes</h1>
      <p>This link has expired. Start a new check to receive an 8-digit code.</p>
      <a className="link" href="/">
        Open Statement Check
      </a>
    </main>
  );
}

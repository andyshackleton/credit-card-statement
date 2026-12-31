'use client';
import { MobileNav } from './MobileNav';
import './arc/foundation.css';
import { useState, useRef, useEffect } from 'react';
import { Button } from './arc/button/button';
import { Accordion } from './arc/accordion/accordion';
import {
  FileText,
  LockKeyhole,
  ShieldCheck,
  X,
  FileSearch,
  HelpCircle,
  BookOpen,
  FileCheck2,
  ChartSpline,
  WalletCards,
  Home,
} from 'lucide-react';
import { example } from './sample.mjs';
import { readPDF } from './reader';
import { Illustration } from './illustration';
import { Plan } from './plan';
import Report from './Report';
import './style.css';
const faq = [
  {
    title: 'Is it free?',
    content: 'Yes. You can check your statement, compare repayments and save your report for free.',
  },
  {
    title: 'Where do I find my statement?',
    content:
      'Open your banking app or online banking and select your credit card. Look under Statements or Documents, choose a month and download the complete PDF. On an iPhone, use Share and then Save to Files.',
  },
  {
    title: 'Which PDFs can I use?',
    content:
      'Choose one complete UK credit card statement up to 15 MB and 30 pages. You need to be able to select text in the PDF. Scans, screenshots and password-protected files won’t work.',
  },
  {
    title: 'Does my statement leave my device?',
    content:
      'The PDF is read in this browser. Statement Check doesn’t upload the file or save the results. Close the report or refresh the page to clear the figures.',
  },
  {
    title: 'What if a figure is missing?',
    content:
      'Statement layouts vary. If a figure is missing or unclear, check your original statement. Page numbers in the report show where to look for figures we found.',
  },
  {
    title: 'How are repayments estimated?',
    content:
      'The calculator applies monthly interest to the remaining balance before taking each fixed payment. It assumes no new spending or fees. If your statement lists different rates or an offer ending, we skip the estimate.',
  },
];
import { Guides } from './Guides';
import { FolderOpen } from 'lucide-react';
function Logo({ onClick }) {
  return (
    <button className="logo" onClick={onClick} aria-label="Statement Check home">
      <img alt="Statement Check" src="/statement-check-02a.svg" width="600" height="100" />
    </button>
  );
}
export default function App() {
  const [page, setPage] = useState('home'),
    [data, setData] = useState(null),
    [modal, setModal] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [drag, setDrag] = useState(false);
  const [initialExtra, setInitialExtra] = useState(25);
  const [section, setSection] = useState('start');
  const destination = useRef('overview'),
    file = useRef(null),
    dialog = useRef(null),
    home = page === 'home';
  useEffect(() => {
    if (modal && !dialog.current.open) dialog.current.showModal();
    if (!modal && dialog.current.open) dialog.current.close();
    dialog.current.scrollTop = 0;
  }, [modal]);
  useEffect(() => {
    if (!home) return;
    function update() {
      const point = Math.min(136, window.innerHeight * 0.25);
      if (!document.getElementById('faq')) return;
      setSection(
        document.getElementById('faq').getBoundingClientRect().top <= point ||
          window.innerHeight + scrollY >= document.documentElement.scrollHeight - 3
          ? 'faq'
          : document.getElementById('repayments').getBoundingClientRect().top <= point
            ? 'repayments'
            : 'start',
      );
    }
    update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    return () => {
      removeEventListener('scroll', update);
      removeEventListener('resize', update);
    };
  }, [home]);
  function go(next, id) {
    setModal('');
    setPage(next);
    if (next === 'home') setData(null);
    requestAnimationFrame(() => {
      const dest = id && document.getElementById(id);
      if (dest) {
        dest.scrollIntoView();
        dest.focus({ preventScroll: true });
      } else {
        window.scrollTo(0, 0);
        document.querySelector('main')?.focus({ preventScroll: true });
      }
    });
  }
  function sample(where = 'overview', extra = 25) {
    setInitialExtra(extra);
    setData(example);
    go(where);
  }
  function choose(target) {
    if (!busy) {
      destination.current =
        typeof target === 'string'
          ? target
          : modal === 'reader' || modal === 'how'
            ? destination.current
            : home
              ? 'overview'
              : page;
      file.current.value = '';
      file.current.click();
    }
  }
  async function parse(f) {
    if (!f || busy) return;
    setModal('reader');
    setBusy('Opening PDF…');
    setError('');
    try {
      const d = await readPDF(f, setBusy);
      setInitialExtra(25);
      setData(d);
      go(destination.current);
    } catch (e) {
      setError(
        /^(Choose|This file|No statement|We couldn)/.test(e.message)
          ? e.message
          : 'Unable to open this PDF. Try a text-based statement.',
      );
    } finally {
      setBusy('');
    }
  }
  const how = () => {
      if (!modal) destination.current = home ? 'overview' : page;
      setModal('how');
    },
    guides = () => setModal('guides'),
    help = () => go('home', 'faq'),
    repay = () => go('home', 'repayments');
  const links = [
    ['How it works', FileSearch, how],
    ['Repayments', ChartSpline, repay],
    ['Guides & tools', BookOpen, guides],
  ];
  useEffect(() => {
    function followLink() {
      const hash = location.hash.slice(1);
      if (hash === 'examples') sample();
      if (hash === 'guides' || hash === 'ownership' || hash === 'how-it-works')
        setModal({ guides: 'guides', ownership: 'privacy', 'how-it-works': 'how' }[hash]);
      if (hash === 'questions') go('home', 'faq');
      if (hash === 'brand' || hash === 'demo') go('home');
    }
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, []);
  const primary = (
    <Button className="cta" size="lg" onClick={choose}>
      <FolderOpen size={19} />
      Choose statement PDF
    </Button>
  );
  const sampleBtn = (
    <Button size="lg" variant="secondary" className="alt" onClick={() => sample()}>
      <FileText size={18} />
      Try a sample
    </Button>
  );
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <input
        hidden
        ref={file}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => {
          const selected = e.target.files[0];
          e.target.value = '';
          parse(selected);
        }}
      />
      <header className="wrap top">
        <Logo onClick={() => go('home')} />
        {home ? (
          <>
            <nav aria-label="Main">
              {links.map(([name, Icon, click]) => (
                <button key={name} onClick={click}>
                  <Icon size={17} />
                  {name}
                </button>
              ))}
            </nav>
            <Button className="cta compact desktop" onClick={choose}>
              Check my statement
            </Button>
            <button className="mobileHow" onClick={how}>
              How it works
            </button>
          </>
        ) : (
          <div className="reportNav">
            <Button className="alt compact" variant="secondary" onClick={() => go('home')}>
              <X size={17} />
              Close report
            </Button>
          </div>
        )}
      </header>
      {home ? (
        <>
          <main id="main" tabIndex={-1}>
            <section
              id="demo"
              className={'hero wrap' + (drag ? ' dragging' : '')}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                destination.current = 'overview';
                parse(e.dataTransfer.files[0]);
              }}
            >
              <div className="copy">
                <div className="eyebrow">
                  <WalletCards />
                  Free UK statement checker
                </div>
                <h1>
                  Your credit card
                  <br />
                  statement, <em>explained.</em>
                </h1>
                <p>
                  See why your balance changed, what you were charged and when to pay. Compare monthly
                  payments to see how much interest you could save.
                </p>
                <div className="actions">
                  {primary}
                  {sampleBtn}
                </div>
                <div className="trust">
                  <button className="privacy" onClick={() => setModal('privacy')}>
                    <LockKeyhole size={16} />
                    Your PDF stays on your device
                  </button>
                  <button className="find" onClick={how}>
                    Find my PDF
                  </button>
                </div>
              </div>
              <Illustration open={() => sample()} />
            </section>
            <section className="repay" id="repayments" tabIndex={-1}>
              <div className="wrap">
                <Plan choose={() => choose('repayments')} more={(amount) => sample('repayments', amount)} />
                <div className="moreCards" id="multiple" tabIndex={-1}>
                  <WalletCards />
                  <div>
                    <strong>Paying off more than one card?</strong>
                    <p>Compare which card to pay off first using the same monthly budget.</p>
                  </div>
                  <Button className="cta compact" onClick={() => choose('cards')}>
                    Choose first PDF
                  </Button>
                  <Button className="alt compact" variant="secondary" onClick={() => sample('cards')}>
                    Try two sample cards
                  </Button>
                </div>
              </div>
            </section>
            <section className="questions wrap" id="faq" tabIndex={-1}>
              <div>
                <div className="eyebrow">
                  <HelpCircle />
                  Help
                </div>
                <h2>Common questions</h2>
                <button className="link booklink" onClick={guides}>
                  <BookOpen size={18} />
                  Browse guides &amp; tools
                </button>
                <p>
                  Struggling with payments?{' '}
                  <a href="https://www.gov.uk/debt-advice" target="_blank" rel="noreferrer">
                    Find free debt advice on GOV.UK
                  </a>
                  .
                </p>
              </div>
              <Accordion items={faq} size="lg" defaultOpen={-1} />
            </section>
          </main>
          <MobileNav
            current={modal === 'guides' ? 'guides' : section}
            items={[
              ['Home', Home, () => go('home'), 'start'],
              ['Repayments', ChartSpline, repay, 'repayments'],
              ['Guides', BookOpen, guides, 'guides'],
              ['Help', HelpCircle, help, 'faq'],
            ]}
            groups={[
              [
                'Statement',
                [
                  ['Home', Home, () => go('home')],
                  ['Choose statement PDF', FolderOpen, choose],
                  ['Try a sample', FileText, () => sample()],
                ],
              ],
              [
                'Repayments',
                [
                  ['Compare monthly payments', ChartSpline, repay],
                  ['Compare multiple cards', WalletCards, () => go('home', 'multiple')],
                ],
              ],
              [
                'Help',
                [
                  ['How it works', FileSearch, how],
                  ['Guides & tools', BookOpen, guides],
                  ['Common questions', HelpCircle, help],
                  ['Privacy', LockKeyhole, () => setModal('privacy')],
                ],
              ],
            ]}
          />
          <footer className="wrap">
            <Logo onClick={() => go('home')} />
            <button onClick={guides}>Guides &amp; tools</button>
            <button onClick={help}>FAQs</button>
            <button onClick={() => setModal('privacy')}>Privacy</button>
            <a href="mailto:hello@creditcardstatement.co.uk">Contact</a>
            <button onClick={() => go('home')}>Back to top</button>
            <span>© Statement Check</span>
          </footer>
        </>
      ) : (
        <Report
          initialExtra={initialExtra}
          key={data.comparison?.textHash ?? 'example'}
          data={data}
          page={page}
          navigate={go}
          choose={choose}
          guides={guides}
        />
      )}
      <dialog
        ref={dialog}
        className={modal === 'how' ? 'howDialog' : undefined}
        aria-labelledby="title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setModal('');
        }}
        onClick={(e) => {
          if (e.target === dialog.current && !busy) setModal('');
        }}
      >
        <div className="modal">
          <Button
            variant="ghost"
            className="close"
            aria-label="Close"
            disabled={!!busy}
            iconOnly
            onClick={() => setModal('')}
          >
            <X size={20} />
          </Button>
          {modal === 'guides' ? (
            <Guides />
          ) : modal === 'reader' ? (
            <>
              <div className="eyebrow">
                <LockKeyhole />
                On this device only
              </div>
              <h2 id="title">{busy ? 'Reading your statement' : 'Try a different PDF'}</h2>
              {busy ? (
                <p role="status">{busy}</p>
              ) : (
                <>
                  <p role="alert">{error}</p>
                  <p>{faq[2].content}</p>
                  {primary}
                  <div className="actions">
                    <button className="link" onClick={how}>
                      Find my PDF
                    </button>
                    {home && (
                      <button className="link" onClick={() => sample()}>
                        Try a sample
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          ) : modal === 'how' ? (
            <>
              <h2 id="title">How it works</h2>
              <div className="howSteps">
                {[
                  [FileSearch, 'Find your statement', faq[1].content],
                  [
                    FileCheck2,
                    'Check the figures',
                    'Choose one unlocked, text-based PDF (up to 15 MB and 30 pages). We’ll show your balance, charges and payment date with page references.',
                  ],
                  [
                    ChartSpline,
                    'Compare repayments',
                    'Change your monthly payment or set a target number of months. For several cards, open Repayments and add a statement for each card.',
                  ],
                ].map(([Icon, label, copy]) => (
                  <section key={label}>
                    <Icon />
                    <div>
                      <strong>{label}</strong>
                      <p>{copy}</p>
                    </div>
                  </section>
                ))}
              </div>
              <div className="howActions">
                {primary}
                {home && sampleBtn}
              </div>
            </>
          ) : modal === 'privacy' ? (
            <>
              <div className="eyebrow">
                <ShieldCheck />
                Privacy
              </div>
              <h2 id="title">Your PDF stays on your device.</h2>
              <p>{faq[3].content}</p>
              <p>
                The report shows figures, dates and page numbers. It leaves out names, card numbers and
                individual transaction descriptions.
              </p>
              {primary}
            </>
          ) : null}
        </div>
      </dialog>
    </>
  );
}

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
  CalendarDays,
} from 'lucide-react';
import { example } from './sample.mjs';
import { readPDF } from './reader';
import { Illustration } from './illustration';
import { Journey, initialModel } from './Journey';
import Report from './Report';
import './style.css';
import './journey.css';
import './editions.css';
import Portfolio from './Portfolio';
import './portfolio.css';
const faq = [
  {
    title: 'Is it free?',
    content:
      'We’re testing three different statement checks per verified email each calendar month. Check one at a time, including different cards. Reopening a checked statement is free. The demo simulates verification and limits. The local PDF checker is still unrestricted during testing.',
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
      'We read PDFs in this browser. Closing the report or refreshing clears the session. Files you choose to download stay wherever you save them. Free report exports are unencrypted. Plus history files use a password you choose.',
  },
  {
    title: 'How do I return next month?',
    content:
      'The Plus demo shows how you could return to your three cards and add a new month. It uses fictional data and resets on refresh. For your own PDFs, only the local checker is available. You can still export an encrypted history file and load it alongside your latest PDF.',
  },
  {
    title: 'Will you tell me what to pay?',
    content:
      'No. My Plan shows estimates based on the amounts or dates you enter. We don’t recommend payments, financial products or debt solutions. You can find free debt advice through the GOV.UK link here.',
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
import { Guides, GuideGroups } from './Guides';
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
  const [entry, setEntry] = useState('');
  function walkthrough(which) {
    window.location.hash = which;
  }
  const [plus, setPlus] = useState(false);
  const [reportPlus, setReportPlus] = useState(false);
  function switchTier(next, tab = view) {
    setPlus(next);
    setModel((prev) => ({ ...prev, month: initialModel.month }));
    jump(tab);
  }
  const [view, setView] = useState('progress');
  const [model, setModel] = useState(initialModel);
  function jump(tab) {
    setView(tab);
    go('home', 'journey');
  }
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
    if (next === 'home' || next === 'account') setData(null);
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
  function sample(where = 'overview') {
    setReportPlus(where === 'cards');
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
      setReportPlus(['plus', 'cards'].includes(destination.current));
      setData(d);
      go(destination.current === 'plus' ? 'overview' : destination.current);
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
    progress = () => jump('progress'),
    repay = () => jump('plan');
  const links = [
    ['How it works', FileSearch, how],
    ['Free & Plus', WalletCards, () => go('home', 'repayments')],
    ['My Progress', ChartSpline, progress],
    ['My Plan', CalendarDays, repay],
    ['Guides & tools', BookOpen, guides],
  ];
  useEffect(() => {
    function followLink() {
      const hash = location.hash.slice(1);
      if (['plus', 'plus-plan', 'start'].includes(hash)) {
        setEntry(hash);
        go('account');
        return;
      }
      if (!hash || hash === 'home') go('home');
      if (hash === 'free' || hash === 'compare') switchTier(false, 'progress');
      if (hash === 'plan' || hash === 'repayments') switchTier(true, 'plan');
      if (hash === 'progress') switchTier(true, 'progress');
      if (hash === 'examples') sample();
      if (hash === 'guides' || hash === 'ownership' || hash === 'how-it-works')
        setModal({ guides: 'guides', ownership: 'privacy', 'how-it-works': 'how' }[hash]);
      if (hash === 'multiple') sample('cards');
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
      Check my PDF
    </Button>
  );
  const sampleBtn = (
    <Button size="lg" variant="secondary" className="alt" onClick={() => walkthrough('start')}>
      <ChartSpline size={18} />
      Try Free demo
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
      {page === 'account' ? (
        <Portfolio key={entry} entry={entry} exit={() => walkthrough('home')} guides={guides} />
      ) : (
        <>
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
                <Button className="cta compact desktop" onClick={() => walkthrough('plus')}>
                  View Plus demo
                </Button>
                <button className="mobileHow" onClick={() => walkthrough('plus')}>
                  Plus demo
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
                      UK credit card statements
                    </div>
                    <h1>
                      Understand your
                      <br />
                      credit card <em>spending.</em>
                    </h1>
                    <p>
                      See why your balance changed and what you paid in interest. Explore different payments
                      for free, or track your progress month by month with Plus.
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
                  <Illustration open={() => walkthrough('plus')} />
                </section>
                <section className="repay" id="repayments" tabIndex={-1}>
                  <div className="wrap">
                    <Journey
                      view={view}
                      jump={jump}
                      model={model}
                      update={setModel}
                      report={() => sample()}
                      plus={plus}
                      switchTier={switchTier}
                      preview={() => walkthrough(plus ? 'plus' : 'start')}
                      cards={() => sample('cards')}
                      choose={() => choose(plus ? 'plus' : 'overview')}
                    />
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
                current={
                  modal === 'guides' || section === 'faq'
                    ? 'guides'
                    : section === 'repayments'
                      ? view
                      : section
                }
                items={[
                  ['Home', Home, () => go('home'), 'start'],
                  ['My Progress', ChartSpline, progress, 'progress'],
                  ['My Plan', CalendarDays, repay, 'plan'],
                  ['Guides', BookOpen, guides, 'guides'],
                ]}
                groups={[
                  [
                    'Statement',
                    [
                      ['Home', Home, () => go('home')],
                      ['Plus dashboard demo', ChartSpline, () => walkthrough('plus')],
                      ['Try Free demo', FileText, () => walkthrough('start')],
                      ['Choose statement PDF', FolderOpen, choose],
                      ['Compare Free and Plus', WalletCards, () => go('home', 'repayments')],
                      ['December sample report', FileText, () => sample()],
                    ],
                  ],
                  [
                    'Repayments',
                    [
                      ['My Progress · Sample', ChartSpline, progress],
                      ['My Plan · Sample', CalendarDays, repay],
                      ['Compare monthly payments', ChartSpline, () => choose('repayments')],
                      ['Multiple cards · Plus preview', WalletCards, () => choose('cards')],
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
              <footer className="wrap siteFooter">
                <div className="footerGrid">
                  <div className="footerStart">
                    <Logo onClick={() => go('home')} />
                    <button onClick={how}>How it works</button>
                    <button onClick={() => walkthrough('plus')}>Plus dashboard demo</button>
                    <button onClick={() => walkthrough('start')}>Free sign-in demo</button>
                    <button onClick={progress}>My Progress · Sample</button>
                    <button onClick={repay}>My Plan · Sample</button>
                    <button onClick={() => choose('repayments')}>Compare repayments with my PDF</button>
                    <button onClick={() => go('home', 'repayments')}>Free &amp; Plus</button>
                    <button onClick={() => sample('cards')}>Two-card sample · Plus</button>
                  </div>
                  <GuideGroups />
                </div>
                <div className="footerBase">
                  <span>© Statement Check</span>
                  <button onClick={help}>Common questions</button>
                  <button onClick={() => setModal('privacy')}>Privacy</button>
                  <a href="mailto:hello@creditcardstatement.co.uk">Contact</a>
                  <button onClick={() => go('home')}>Back to top ↑</button>
                </div>
              </footer>
            </>
          ) : (
            <Report
              initialPlus={reportPlus}
              explorePlus={() => switchTier(true, 'progress')}
              key={data.comparison?.textHash ?? 'example'}
              data={data}
              page={page}
              navigate={go}
              choose={choose}
              guides={guides}
            />
          )}
        </>
      )}
      <dialog
        ref={dialog}
        className={modal === 'how' ? 'howDialog' : modal === 'guides' ? 'guideDialog' : undefined}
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
                    'My Progress',
                    'Choose one unlocked, text-based PDF (up to 15 MB and 30 pages). We’ll show your balance, charges and payment date with page references.',
                  ],
                  [
                    ChartSpline,
                    'My Plan',
                    'Compare payment amounts and dates you choose. Free covers one statement. In the Plus preview you can add months, save a scenario and compare cards.',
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

'use client';
import { ResultsNote } from './ResultsNote';
import { PrivacyDetails } from './PrivacyDetails';
import { MobileNav } from './MobileNav';
import './arc/foundation.css';
import { useState, useRef, useEffect, useId } from 'react';
import { Button } from './arc/button/button';
import { Accordion } from './arc/accordion/accordion';
import {
  FileText,
  ArrowRight,
  Files,
  FolderOpen,
  LockKeyhole,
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
import { ImportMonths } from './ImportMonths';
import { Illustration } from './illustration';
import { Journey, initialModel } from './Journey';
import Report, { StatementDetails } from './Report';
import './style.css';
import './journey.css';
import './editions.css';
import Portfolio, { FreeDashboard } from './Portfolio';
import './portfolio.css';
import { WorkspaceExample } from './WorkspaceExample';
import { Member } from './SavedPlus';
import { Verify, Consent, ChooseCard, request, nextCard } from './Member';
import { summarise } from './history.mjs';
import './member.css';
import './statement.css';
import './card-facts.css';
import './alerts.css';
const faq = [
  {
    title: 'Is it free?',
    content:
      'Verify your email to check three different statements each calendar month, one at a time. We’ll email you an 8-digit code for each Free upload. You can use different cards. Reopening the same PDF this month is free. Plus has no monthly check limit during the preview. No payment is taken.',
  },
  {
    title: 'Where do I find my statement?',
    content:
      'Open your banking app or online banking and select your credit card. Look under Statements or Documents, choose a month and download the complete PDF. On an iPhone, use Share and then Save to Files.',
  },
  {
    title: 'Which PDFs can I use?',
    content:
      'Free checks one PDF at a time. In Plus, select PDFs from several cards and months at once, then check the suggested groups. Each PDF can be up to 15 MB and 30 pages. You need to be able to select text in the PDF. Scans, screenshots and password-protected files won’t work.',
  },
  {
    title: 'Do I need an account to try Plus?',
    content:
      'You don’t need to sign up first or upload a statement on Free. Choose Try Plus and enter your email. After you enter the 8-digit code, you can choose whether to start saving your history. If you already use Plus, the code takes you straight to your dashboard. The preview is free and won’t start a paid subscription.',
  },
  {
    title: 'Can I add statements from several cards at once?',
    content:
      'Yes. Choose Try Plus and enter your email. You can start with Plus straight away or sign in to an existing account. Tap Add statements and select your PDFs together. They can cover different cards and months. We’ll suggest groups and flag anything uncertain. Review the groups, move or leave out any PDFs and save in one go.',
  },
  {
    title: 'Does my statement leave my device?',
    content:
      'Your PDF is read in this browser. Free keeps your last report in this tab for this visit and sends a fingerprint to recognise repeats. We keep a keyed marker and the monthly count, without statement figures. Plus sends statement dates, balances, payments, minimums, due dates, alert settings, spending, interest, fees, credit limit, purchase rate, whether a single rate applies, nicknames and any saved payment scenario and target month to our server for encrypted storage. The server can decrypt them when you sign in. Downloaded CSV and JSON reports are unencrypted.',
  },
  {
    title: 'How do I return next month?',
    content:
      'Use the same email address on your next visit. You’ll receive a code for each Free upload. With Plus, sign in to see your saved figures in My Progress or explore payments in My Plan without choosing a PDF. During the same visit, Free lets you reopen your last report in this tab without another code. After refreshing, closing the tab or signing out, choose the PDF again.',
  },
  {
    title: 'Will you tell me what to pay?',
    content: (
      <>
        No. You choose the amount for each card and any target date. We don’t recommend financial products or
        debt solutions. <ResultsNote />
      </>
    ),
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
function Logo({ onClick }) {
  return (
    <button className="logo" onClick={onClick} aria-label="Statement Check home">
      <img alt="Statement Check" src="/statement-check-02a.svg" width="600" height="100" />
    </button>
  );
}
function HomeAction({ icon: Icon, label, hint, primary, plusEntry, onClick }) {
  const offer = plusEntry && !primary;
  const hintId = useId();
  return (
    <Button
      size="lg"
      aria-label={label}
      aria-describedby={offer ? hintId + '-offer ' + hintId : hintId}
      variant={primary ? 'primary' : 'secondary'}
      className={'homeAction ' + (primary ? 'cta' : 'alt') + (plusEntry ? ' plusEntry' : '')}
      onClick={onClick}
    >
      <span className="homeActionText">
        <Icon size={22} aria-hidden="true" />
        <span>
          <strong>
            {label}
            {offer && (
              <span id={hintId + '-offer'} className="previewLabel">
                Free preview
              </span>
            )}
          </strong>
          <small id={hintId}>{hint}</small>
        </span>
        <ArrowRight size={19} aria-hidden="true" />
      </span>
    </Button>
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
  const [profile, setProfile] = useState(null),
    [activeCard, setCard] = useState(null),
    [cloudError, setCloudError] = useState('');
  const visitEnds = useRef(0),
    visitEmail = useRef(''),
    pending = useRef(null),
    intent = useRef(null),
    authEpoch = useRef(0);
  // Only the parsed result of a successful Free check belongs to this visit.
  // Keep it separate from the open report so an upgrade cannot save a closed one.
  const [freeReport, setFreeReport] = useState(null);
  const [planDraft, setPlanDraft] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(null);
  const [batch, setBatch] = useState(null);
  const [recent, setRecent] = useState(null);
  const [dashboardKey, refreshDashboard] = useState(0);
  function toggleDetails(open, report = data, card = activeCard) {
    setDetailsOpen(open ? { report, card } : null);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.getElementById(open ? 'statementDetails' : 'main')?.focus({ preventScroll: true });
    });
  }
  function dashboard(view = 'progress', report = null, card = null) {
    setMemberView(view);
    setCard(card);
    refreshDashboard((n) => n + 1);
    go('member');
    setData(report);
  }
  const canResume = !!freeReport && !!profile?.guard && !profile.plus && freeReport.guard === profile.guard;
  function clearFreeReport() {
    setFreeReport(null);
    setPlanDraft(null);
    setCloudError('');
  }
  async function resumeFree(where = 'overview') {
    if (busy || !canResume) return;
    const epoch = authEpoch.current;
    setCloudError('');
    setBusy('Reopening…');
    try {
      const current = await request('status', { guard: profile.guard });
      if (epoch !== authEpoch.current) return;
      if (!current.signedIn || current.plus || current.guard !== freeReport.guard) {
        resetSession();
        return;
      }
      setProfile(current);
      dashboard(where === 'repayments' ? 'plan' : 'progress', freeReport.data);
    } catch (e) {
      if (epoch === authEpoch.current) setCloudError(e.message);
    } finally {
      setBusy('');
    }
  }
  function closeModal() {
    setBatch(null);
    pending.current = null;
    intent.current = null;
    setModal('');
    setError('');
  }
  function resetSession() {
    authEpoch.current++;
    visitEnds.current = 0;
    visitEmail.current = '';
    setBusy('');
    setReportPlus(false);
    setProfile(null);
    setCard(null);
    clearFreeReport();
    go('home');
  }
  useEffect(() => {
    if (!profile?.guard) return;
    let mounted = true;
    async function refresh(event) {
      if (event?.persisted || Date.now() >= visitEnds.current) {
        resetSession();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      const epoch = authEpoch.current;
      try {
        const current = await request('status', { guard: profile.guard });
        if (!mounted || epoch !== authEpoch.current) return;
        if (current.guard !== profile.guard) resetSession();
        else setProfile(current);
      } catch {}
    }
    // The server preserves the original expiry when Free upgrades to Plus.
    // Also check the deadline on return from a suspended mobile tab.
    const timeout = window.setTimeout(resetSession, Math.max(0, visitEnds.current - Date.now()));
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [profile?.guard]);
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
    closeModal();
    setDetailsOpen(false);
    setPage(next);
    setRecent(null);
    if (next === 'home' || next === 'account' || next === 'member') setData(null);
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
  const [memberView, setMemberView] = useState('progress');
  function openAccount() {
    setMemberView('progress');
    if (busy) return;
    pending.current = null;
    intent.current = null;
    setError('');
    setCloudError('');
    if (!profile) {
      setModal('verify');
      return;
    }
    dashboard('progress');
  }
  const plusLabel = profile?.plus ? 'Add statements' : 'Try Plus';
  const showPlus = !profile || profile.plus || profile.canEnable;
  function openPlus() {
    if (busy) return;
    if (profile?.plus) return choose('overview');
    if (profile?.canEnable) return invite();
    if (profile) return openAccount();
    pending.current = null;
    intent.current = null;
    setError('');
    setModal('plusSignIn');
  }
  function addToCard(id) {
    intent.current = id;
    choose('overview');
  }
  function verified(user, email, started) {
    visitEnds.current = started + 12 * 60 * 60 * 1000;
    setMemberView('progress');
    clearFreeReport();
    setDetailsOpen(false);
    setCard(null);
    setRecent(null);
    setData(null);
    setPage('member');
    refreshDashboard((n) => n + 1);
    visitEmail.current = email;
    authEpoch.current++;
    setProfile(user);
    if (pending.current) {
      // Keep the verified upload available whichever plan the owner chooses.
      if (user.trialSetup && !profile) setModal('trialUpload');
      else continueWithFile(user);
    } else {
      go('member');
      if ((modal === 'plusSignIn' || user.trialSetup) && !user.plus && user.canEnable) invite();
    }
  }
  async function commit(user, action, values = {}) {
    const epoch = authEpoch.current;
    if (!user) throw Error('Please sign in again.');
    try {
      const updated = await request(action, {
        guard: user.guard,
        version: user.version,
        ...values,
        ...(action === 'reminder' && values.emailConsent ? { email: visitEmail.current } : {}),
      });
      if (epoch !== authEpoch.current) throw Error('Your sign-in changed. Please refresh.');
      setProfile(updated);
      return updated;
    } catch (e) {
      if (e.status === 401 && epoch === authEpoch.current) {
        resetSession();
        setModal('verify');
      }
      throw e;
    }
  }
  async function manageData(action, confirm) {
    const epoch = authEpoch.current;
    try {
      const result = await request(action, { guard: profile.guard, confirm });
      if (epoch !== authEpoch.current) throw Error('Your visit has ended.');
      if (action === 'erase' && result.deleted === true) {
        resetSession();
        setModal('deleted');
      }
      return result;
    } catch (e) {
      if (e.status === 401 && epoch === authEpoch.current) {
        resetSession();
        setModal('verify');
      }
      throw e;
    }
  }
  async function logout() {
    // Forget the visit before contacting the server, even when offline.
    const guard = profile.guard;
    resetSession();
    const epoch = authEpoch.current;
    setBusy('Signing out…');
    try {
      await request('logout', { guard });
    } catch {
      if (epoch === authEpoch.current) setModal('logoutUnconfirmed');
    } finally {
      if (epoch === authEpoch.current) setBusy('');
    }
  }
  async function remove(id) {
    setBusy('Removing…');
    setCloudError('');
    try {
      await commit(profile, 'remove', { card: id });
      if (activeCard === id || recent?.reports.has(id)) {
        setRecent(null);
        setCard(null);
        setData(null);
        setDetailsOpen(false);
      }
      return true;
    } catch (e) {
      setCloudError(e.message);
      return false;
    } finally {
      setBusy('');
    }
  }
  function invite() {
    setError('');
    setModal('consent');
  }
  async function enable() {
    setBusy('Enabling Plus…');
    setError('');
    try {
      const current = await commit(profile, 'enable', { consent: true });
      authEpoch.current++;
      clearFreeReport();
      if (modal === 'trialUpload') {
        setBusy('');
        return await continueWithFile(current);
      }
      if (data && data !== example) {
        const row = summarise(data);
        let id = null;
        if (row) {
          id = nextCard(current.cards);
          await commit(current, 'add', { row, card: id });
        }
        dashboard('progress', data, id);
      } else dashboard();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }
  async function parse(files) {
    if (!files.length || busy) return;
    const multiple = files.length > 1;
    if (multiple && (!profile?.plus || files.length > 600)) {
      setError(
        profile?.plus
          ? 'Select up to 600 PDFs at a time.'
          : 'Choose one PDF at a time, or try Plus to add several months.',
      );
      setModal('reader');
      return;
    }
    const f = multiple ? files : files[0];
    if (
      !multiple &&
      (f.size > 15 * 1024 * 1024 || !(f.type === 'application/pdf' || /\.pdf$/i.test(f.name)))
    ) {
      setError('Choose a PDF of 15 MB or less.');
      setModal('reader');
      return;
    }
    pending.current = f;
    if (page !== 'member') intent.current = null;
    setError('');
    if (!profile?.plus) {
      setModal('verify');
      return;
    }
    const epoch = authEpoch.current;
    setBusy('Checking your account…');
    setModal('reader');
    try {
      const user = await request('status', { guard: profile.guard });
      if (epoch !== authEpoch.current) return;
      if (!user.signedIn || user.guard !== profile.guard) {
        resetSession();
        pending.current = f;
        setModal('verify');
        return;
      }
      setProfile(user);
      setBusy('');
      return continueWithFile(user);
    } catch (e) {
      if (epoch !== authEpoch.current) return;
      setError(e.message);
      pending.current = null;
      setBusy('');
    }
  }
  async function saveBatch(values, reports, skipped) {
    const epoch = authEpoch.current;
    setBusy('Saving…');
    try {
      const updated = await commit(batch.user, 'import', values);
      if (epoch !== authEpoch.current) return;
      const groups = values.groups;
      const single = reports.size === 1 ? updated.cards.find((c) => reports.has(c.id)) : null;
      dashboard('progress', null, single?.id ?? null);
      const count = groups.reduce((n, g) => n + g.rows.length, 0);
      setRecent({
        reports,
        message:
          'Added ' +
          count +
          (count === 1 ? ' statement' : ' statements') +
          ' to ' +
          (single
            ? single.name || 'Card ' + single.id
            : groups.length + (groups.length === 1 ? ' card' : ' cards')) +
          (skipped ? ' · ' + skipped + ' skipped' : ''),
      });
    } finally {
      if (epoch === authEpoch.current) setBusy('');
    }
  }
  function continueWithFile(user) {
    if (Array.isArray(pending.current)) {
      const files = pending.current,
        card = intent.current;
      pending.current = null;
      intent.current = null;
      if (!user.plus) {
        setError('Use Plus to add several months. Free checks one PDF at a time.');
        setModal('reader');
        return;
      }
      setBatch({
        files,
        user,
        card: user.cards.some((c) => c.id === card) ? card : null,
        provider: card && activeCard === card ? data?.comparison?.name : null,
      });
      setModal('batch');
      return;
    }
    if (user.plus && user.cards.length && !intent.current) {
      setModal('pickCard');
      return;
    }
    return readSelected(user, user.plus ? intent.current || 1 : null);
  }
  async function readSelected(user, id) {
    const epoch = authEpoch.current;
    const f = pending.current;
    pending.current = null;
    intent.current = null;
    if (!f) return;
    setModal('reader');
    setBusy('Opening PDF…');
    setError('');
    try {
      const d = await readPDF(f, (message) => {
        if (epoch === authEpoch.current) setBusy(message);
      });
      if (epoch !== authEpoch.current) return;
      let savedCard = null;
      try {
        if (user.plus) {
          const row = summarise(d);
          if (row) {
            setBusy('Saving monthly figures…');
            await commit(user, 'add', { card: id, row });
            savedCard = id;
          } else {
            await commit(user, 'resume');
          }
        } else {
          setBusy('Checking your Free allowance…');
          await commit(user, 'check', { fingerprint: d.comparison.textHash });
        }
      } catch (e) {
        if (epoch !== authEpoch.current) return;
        setError(e.message);
        if (e.status !== 401) setModal('accountError');
        return;
      }
      if (epoch !== authEpoch.current) return;
      if (!user.plus) setFreeReport({ guard: user.guard, data: d });
      dashboard(destination.current === 'repayments' ? 'plan' : 'progress', d, savedCard);
    } catch (e) {
      if (epoch !== authEpoch.current) return;
      setError(
        /^(Choose|This file|No statement|We couldn)/.test(e.message)
          ? e.message
          : 'Unable to open this PDF. Try a text-based statement.',
      );
    } finally {
      if (epoch === authEpoch.current) setBusy('');
    }
  }
  const how = () => {
      if (!modal) destination.current = home ? 'overview' : page;
      setModal('how');
    },
    privacy = () => setModal('privacy'),
    guides = () => setModal('guides'),
    help = () => go('home', 'faq'),
    navigate = (tab) => {
      if (!profile) return jump(tab);
      if (canResume) return resumeFree(tab === 'plan' ? 'repayments' : 'overview');
      dashboard(tab);
    },
    progress = () => navigate('progress'),
    repay = () => navigate('plan');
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
      if (['plus-dashboard', 'plus', 'plus-plan', 'start', 'free-account', 'free-return'].includes(hash)) {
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
      {profile?.plus ? 'Add statements' : 'Choose my PDF'}
    </Button>
  );
  const sampleBtn = (
    <Button size="lg" variant="secondary" className="alt" onClick={() => walkthrough('plus')}>
      <ChartSpline size={18} />
      See an example
    </Button>
  );
  return (
    <>
      <a className="skip" href={detailsOpen ? '#statementDetails' : '#main'}>
        Skip to content
      </a>
      <input
        hidden
        ref={file}
        multiple={!!profile?.plus}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => {
          const selected = Array.from(e.target.files);
          e.target.value = '';
          parse(selected);
        }}
      />
      {page === 'account' && entry === 'plus-dashboard' ? (
        <WorkspaceExample exit={() => walkthrough('home')} />
      ) : page === 'account' ? (
        <Portfolio key={entry} entry={entry} exit={() => walkthrough('home')} guides={guides} />
      ) : page === 'member' && profile ? (
        <>
          <div className="accountPreview" hidden={!!detailsOpen} key={dashboardKey}>
            {profile.plus ? (
              <Member
                initialView={memberView}
                initialCard={activeCard}
                report={data}
                recent={recent}
                dismiss={() => setRecent((r) => r && { ...r, message: '' })}
                details={(month, id) => toggleDetails(true, recent?.reports.get(id)?.get(month) ?? data, id)}
                manageData={manageData}
                privacy={privacy}
                {...{ profile, logout, remove, busy }}
                save={(action, values) => commit(profile, action, values)}
                choose={addToCard}
                error={cloudError}
                back={() => go('home')}
              />
            ) : (
              <FreeDashboard
                profile={profile}
                initialView={memberView}
                report={canResume ? data : null}
                details={() => toggleDetails(true)}
                draft={planDraft}
                onDraft={setPlanDraft}
                closeReport={() => dashboard()}
                manageData={manageData}
                privacy={privacy}
                choose={() => addToCard(null)}
                resume={canResume ? resumeFree : null}
                clearReport={clearFreeReport}
                upgrade={invite}
                exit={() => go('home')}
                guides={guides}
                logout={logout}
                busy={busy}
                error={cloudError}
              />
            )}
          </div>
          {detailsOpen && (
            <StatementDetails
              data={detailsOpen.report}
              profile={profile}
              cardId={detailsOpen.card}
              sync={(action, values) => commit(profile, action, values)}
              close={() => toggleDetails(false)}
              replace={(report) => dashboard('progress', report, detailsOpen.card)}
              addFiles={(files) => {
                intent.current = detailsOpen.card;
                parse(files);
              }}
              forget={() => dashboard()}
            />
          )}
        </>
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
                <Button className="cta compact desktop" onClick={openAccount}>
                  {profile ? 'My account' : 'Sign in'}
                </Button>
                <button className="mobileHow" onClick={openAccount}>
                  {profile ? 'My account' : 'Sign in'}
                </button>
              </>
            ) : (
              <div className="reportNav">
                <Button
                  className="alt compact"
                  variant="secondary"
                  onClick={() => go(profile && data !== example ? 'member' : 'home')}
                >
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
                    parse(Array.from(e.dataTransfer.files));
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
                      See why your balance changed, what you paid in interest and how different payments
                      compare.
                    </p>
                    <div className="homeActions">
                      {!profile?.plus && (
                        <HomeAction
                          icon={FileText}
                          primary
                          label="Check one statement for free"
                          hint={
                            profile
                              ? profile.left + ' of 3 checks left · Verify by email'
                              : '3 checks a month · Verify by email'
                          }
                          onClick={() => choose('overview')}
                        />
                      )}
                      {showPlus && (
                        <HomeAction
                          icon={Files}
                          plusEntry
                          primary={profile?.plus}
                          label={plusLabel}
                          hint="Upload multiple statements at once"
                          onClick={openPlus}
                        />
                      )}
                      {profile?.plus && (
                        <HomeAction
                          icon={ChartSpline}
                          label="Open my dashboard"
                          hint="View My Progress and My Plan"
                          onClick={openAccount}
                        />
                      )}
                    </div>
                    <div className="homeHelp">
                      <button onClick={() => walkthrough('plus')}>
                        <ChartSpline size={16} />
                        See an example
                      </button>
                      <button onClick={how}>Find my PDF</button>
                    </div>
                    <button className="privacy homePrivacy" onClick={privacy}>
                      <LockKeyhole size={15} />
                      Your PDFs stay on your device
                    </button>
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
                      choose={plus && showPlus ? openPlus : () => choose('overview')}
                      plusLabel={showPlus ? plusLabel : null}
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
                      ...(showPlus ? [[plusLabel, Files, openPlus]] : []),
                      ['Plus dashboard demo', ChartSpline, () => walkthrough('plus')],
                      ['Try Free demo', FileText, () => walkthrough('start')],
                      ...(!profile?.plus ? [['Choose statement PDF', FolderOpen, choose]] : []),
                      ['Compare Free and Plus', WalletCards, () => go('home', 'repayments')],
                      ['December sample report', FileText, () => sample()],
                    ],
                  ],
                  [
                    'Repayments',
                    [
                      ['My Progress · Sample', ChartSpline, () => jump('progress')],
                      ['My Plan · Sample', CalendarDays, () => jump('plan')],
                      ['Compare monthly payments', ChartSpline, () => choose('repayments')],
                      ...(showPlus ? [['Multiple cards · Plus preview', WalletCards, openPlus]] : []),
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
                    <button onClick={() => walkthrough('plus-dashboard')}>Plus dashboard demo</button>
                    <button onClick={() => walkthrough('plus')}>Plus walkthrough</button>
                    <button onClick={() => walkthrough('free-account')}>Free dashboard</button>
                    <button onClick={() => walkthrough('start')}>First Free upload</button>
                    <button onClick={() => walkthrough('free-return')}>Returning Free upload</button>
                    <button onClick={() => jump('progress')}>My Progress · Sample</button>
                    <button onClick={() => jump('plan')}>My Plan · Sample</button>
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
                  <a href="/terms.html" target="_blank" rel="noreferrer">
                    Terms of use
                  </a>
                  <a href="mailto:hello@creditcardstatement.co.uk">Contact</a>
                  <button onClick={() => go('home')}>Back to top ↑</button>
                </div>
              </footer>
            </>
          ) : (
            <Report
              initialPlus={reportPlus}
              explorePlus={() => switchTier(true, 'progress')}
              key={(data.comparison?.textHash ?? 'example') + reportPlus + (activeCard ?? '')}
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
        className={
          modal === 'batch'
            ? 'importDialog'
            : modal === 'how'
              ? 'howDialog'
              : modal === 'guides'
                ? 'guideDialog'
                : modal === 'privacy'
                  ? 'privacyDialog'
                  : undefined
        }
        aria-labelledby="title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) closeModal();
        }}
        onClick={(e) => {
          if (e.target === dialog.current && !busy) closeModal();
        }}
      >
        <div className="modal">
          <Button
            variant="ghost"
            className="close"
            aria-label="Close"
            disabled={!!busy}
            iconOnly
            onClick={closeModal}
          >
            <X size={20} />
          </Button>
          {modal === 'verify' || modal === 'plusSignIn' ? (
            <Verify
              plusEntry={modal === 'plusSignIn'}
              hasFile={!!pending.current}
              initialEmail={profile && !profile.plus && pending.current ? visitEmail.current : ''}
              done={verified}
              busy={busy}
              setBusy={setBusy}
            />
          ) : modal === 'consent' || modal === 'trialUpload' ? (
            <Consent
              trialSetup={profile?.trialSetup}
              withReport={modal === 'trialUpload' || (!!data && data !== example)}
              decline={modal === 'trialUpload' ? () => continueWithFile(profile) : closeModal}
              {...{ busy, enable, error }}
            />
          ) : modal === 'batch' && batch && profile?.plus ? (
            <ImportMonths batch={batch} busy={busy} save={saveBatch} close={closeModal} />
          ) : modal === 'pickCard' ? (
            <ChooseCard cards={profile.cards} select={(id) => readSelected(profile, id)} />
          ) : modal === 'accountError' ? (
            <>
              <h2 id="title">Check paused</h2>
              <p role="alert">{error}</p>
              <button className="link" onClick={openAccount}>
                My account
              </button>{' '}
              <div className="actions">
                <button className="link" onClick={guides}>
                  Free guides &amp; tools
                </button>
                <button className="link" onClick={closeModal}>
                  Close
                </button>
              </div>
            </>
          ) : modal === 'guides' ? (
            <Guides />
          ) : modal === 'reader' ? (
            <>
              <div className="eyebrow">
                <LockKeyhole />
                Your PDF stays on this device
              </div>
              <h2 id="title">{busy ? 'Checking your statement' : 'Try a different PDF'}</h2>
              {busy ? (
                <p role="status">{busy}</p>
              ) : (
                <>
                  <p role="alert">{error}</p>
                  <p>{faq[2].content}</p>
                  {primary}
                  <div className="actions">
                    {home && !profile?.plus && showPlus && (
                      <button className="link" onClick={openPlus}>
                        {plusLabel}
                      </button>
                    )}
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
                    'Free checks one PDF at a time with an email code. Choose Try Plus to add several PDFs at once. We’ll group them by card for you to review.',
                  ],
                  [
                    ChartSpline,
                    'My Plan',
                    'Choose your own amounts and compare estimated dates and interest. Plus can save your scenario across cards.',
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
                {home &&
                  (!profile?.plus && showPlus ? (
                    <Button size="lg" className="alt" variant="secondary" onClick={openPlus}>
                      <Files size={18} />
                      {plusLabel}
                    </Button>
                  ) : (
                    sampleBtn
                  ))}
              </div>
            </>
          ) : modal === 'deleted' ? (
            <>
              <h2 id="title">Your account has been deleted</h2>
              <p role="status">
                Your saved data and pending reminders are gone. All sign-ins have ended. Files you downloaded
                and calendar entries stay on your devices.
              </p>
            </>
          ) : modal === 'logoutUnconfirmed' ? (
            <>
              <h2 id="title">This tab is signed out</h2>
              <p role="alert">
                Your information has been cleared from this tab. We couldn’t confirm sign-out with the server.
                If you’re using a shared device, close the browser.
              </p>
            </>
          ) : modal === 'privacy' ? (
            <PrivacyDetails />
          ) : null}
        </div>
      </dialog>
    </>
  );
}

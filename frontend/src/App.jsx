import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown,
  Clock3, Gift, HeartHandshake, LockKeyhole, Menu, ShieldCheck, Sparkles, TicketCheck,
  Trophy, Users, WalletCards, X,
} from 'lucide-react';
import styles from './styles/Giveaway.module.css';
import { currencyLabels, giveawayFAQs } from './data/content.js';
import { apiRequest, clearAccessToken, getAccessToken, storeAccessToken } from './services/api.js';
import giftTicketImage from './assets/Assets/ChatGPT Image Aug 19, 2026, 01_36_29 PM.png';
import giftBoxImage from './assets/Assets/ChatGPT Image Aug 19, 2026, 01_40_53 PM.png';
import phoneImage from './assets/Assets/ChatGPT Image Aug 19, 2026, 01_49_05 PM.png';
import watchImage from './assets/Assets/ChatGPT Image Aug 19, 2026, 01_55_25 PM.png';
import airPodsImage from './assets/Assets/ChatGPT Image Aug 19, 2026, 02_06_07 PM.png';
import amazon2000Image from './assets/Assets/ChatGPT Image Aug 19, 2026, 03_22_24 PM.png';
import amazon500Image from './assets/Assets/ChatGPT Image Aug 19, 2026, 03_27_44 PM.png';
import amazon20Image from './assets/Assets/ChatGPT Image Aug 19, 2026, 05_07_43 PM.png';
import giftBoxHeroImage from './assets/Assets/img.png';

const formatNumber = (number) => new Intl.NumberFormat('en-IN').format(number);
const dateLabel = (date) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date));

function useGiveaways() {
  const [giveaways, setGiveaways] = useState([]);
  const [previousWinners, setPreviousWinners] = useState([]);
  const [currentWinners, setCurrentWinners] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [state, setState] = useState('loading');
  const [message, setMessage] = useState('');
  const load = async () => {
    setState('loading');
    setMessage('');
    try {
      const [giveawaysResult, winnersResult] = await Promise.all([
        apiRequest('/api/giveaways'),
        apiRequest('/api/giveaways/previous/winners'),
      ]);
      const list = giveawaysResult.giveaways ?? [];
      const finalizedResults = await Promise.all(list.filter((item) => item.status === 'ENDED').map((item) => apiRequest(`/api/giveaways/${encodeURIComponent(item.id)}/winners`)));
      setGiveaways(list);
      setPreviousWinners(winnersResult.winners ?? []);
      setCurrentWinners(finalizedResults.flatMap((result) => result.winners ?? []));
      setStatistics(giveawaysResult.stats ?? null);
      setState((giveawaysResult.giveaways ?? []).length ? 'ready' : 'empty');
    } catch (error) {
      setMessage(error.message);
      setState('error');
    }
  };
  useEffect(() => { load(); }, []);
  return { giveaways, previousWinners, currentWinners, statistics, state, message, reload: load };
}

function Navigation({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  return (
    <header className={styles.navWrap}>
      <nav className={`${styles.nav} container`} aria-label="Main navigation">
        <Link to="/" className={styles.brand} aria-label="VELOOP Rewards home" onClick={() => setOpen(false)}>
          <span className={styles.brandMark}>v</span><span>VELOOP<span className={styles.brandSub}>rewards</span></span>
        </Link>
        <button className={styles.mobileMenu} type="button" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={21} /> : <Menu size={21} />}
        </button>
        <div className={`${styles.navLinks} ${open ? styles.navOpen : ''}`}>
          <a href="/#rewards" onClick={() => setOpen(false)}>Giveaways</a>
          <a href="/#how-it-works" onClick={() => setOpen(false)}>How it works</a>
          <a href="/#winners" onClick={() => setOpen(false)}>Winners</a>
          {user && <Link to="/wallet" onClick={() => setOpen(false)}>My wallet</Link>}
          {user?.role === 'ADMIN' && <Link to="/admin" onClick={() => setOpen(false)}>Admin</Link>}
          {user ? (
            <button className={styles.navAccount} type="button" onClick={onLogout}>
              <span className={styles.avatar}>{user.name?.slice(0, 1).toUpperCase() ?? 'V'}</span>
              <span>{user.name ?? 'My account'} · Sign out</span>
            </button>
          ) : (
            <Link className={styles.navLogin} to="/login">Log in <ArrowUpRight size={15} /></Link>
          )}
        </div>
      </nav>
    </header>
  );
}

function Countdown({ endsAt, compact = false, onExpire }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, new Date(endsAt).getTime() - Date.now()));
  const expirationHandled = useRef(false);
  useEffect(() => {
    expirationHandled.current = false;
    const update = () => {
      const next = Math.max(0, new Date(endsAt).getTime() - Date.now());
      setRemaining(next);
      if (next === 0 && !expirationHandled.current) {
        expirationHandled.current = true;
        onExpire?.();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [endsAt, onExpire]);
  const totalSeconds = Math.floor(remaining / 1000);
  const values = [
    Math.floor(totalSeconds / 86400),
    Math.floor((totalSeconds % 86400) / 3600),
    Math.floor((totalSeconds % 3600) / 60),
    totalSeconds % 60,
  ];
  return compact
    ? <span>{values[0]}d {String(values[1]).padStart(2, '0')}h left</span>
    : <span className={styles.countdownDigits} aria-label={`${values[0]} days, ${values[1]} hours, ${values[2]} minutes, ${values[3]} seconds`}>
      {values.map((value, index) => <span key={index}>{String(value).padStart(2, '0')}<small>{['DAYS', 'HRS', 'MIN', 'SEC'][index]}</small></span>)}
    </span>;
}

function ProductVisual({ type, title = '', large = false }) {
  const assetMap = {
    phone: phoneImage,
    watch: watchImage,
    audio: airPodsImage,
    voucher: amazon500Image,
    ticket: giftTicketImage,
    box: giftBoxImage,
    'amazon-2000': amazon2000Image,
    'amazon-500': amazon500Image,
    'amazon-20': amazon20Image,
    hero: giftBoxHeroImage,
  };

  const voucherAsset = title.includes('₹2,000')
    ? amazon2000Image
    : title.includes('₹20')
      ? amazon20Image
      : amazon500Image;
  const asset = type === 'voucher' ? voucherAsset : assetMap[type] ?? assetMap.phone;

  return (
    <div className={`${styles.productVisual} ${styles.visualImageWrap} ${large ? styles.visualLarge : ''}`} aria-hidden="true">
      <img src={asset} alt="" className={styles.productVisualImage} />
      <span className={styles.visualOrb} />
      <span className={styles.visualSparkle}><Sparkles size={large ? 19 : 14} /></span>
    </div>
  );
}

function StatusPill({ status }) {
  return <span className={`${styles.statusPill} ${status === 'ACTIVE' ? styles.statusActive : styles.statusUpcoming}`}><span />{status === 'ACTIVE' ? 'GIVEAWAY LIVE' : status}</span>;
}

function PrizeCard({ giveaway }) {
  return (
    <article className={styles.prizeCard}>
      <Link className={styles.cardLink} to={`/giveaway/${giveaway.slug}`} aria-label={`View ${giveaway.title} giveaway details`}>
        <div className={styles.cardArtwork}>
          <span className={styles.cardGlow} />
          <span className={styles.prizeLabel}>{giveaway.label}</span>
          <span className={styles.cardStatus}><StatusPill status={giveaway.status} /></span>
          <ProductVisual type={giveaway.visual} title={giveaway.title} />
          <span className={styles.cardValue}><small>GRAND PRIZE</small><strong>{giveaway.value}</strong></span>
          <span className={styles.winnerCount}><Trophy size={13} /> {giveaway.winners} {giveaway.winners === 1 ? 'winner' : 'winners'}</span>
        </div>
        <div className={styles.cardBody}>
          <div className={styles.cardTitleRow}><h3>{giveaway.title}</h3><ArrowUpRight size={17} /></div>
          <p>{giveaway.description}</p>
          <div className={styles.cardMeta}>
            <span><Users size={14} /> {formatNumber(giveaway.participants)} joined</span>
            <span><Clock3 size={14} /> {giveaway.status === 'ACTIVE' ? <Countdown endsAt={giveaway.endsAt} compact /> : giveaway.status === 'UPCOMING' ? 'Coming soon' : 'Draw ended'}</span>
          </div>
          <div className={styles.cardFooter}>
            <span><small>WAYS TO ENTER</small><strong>{giveaway.activities.length} activities · up to {giveaway.prizes.reduce((total, prize) => total + prize.winnerCount, 0)} winners</strong></span>
            <span className={styles.joinLink}>View giveaway <ArrowRight size={15} /></span>
          </div>
        </div>
      </Link>
    </article>
  );
}

function GiveawaysGrid({ giveaways }) {
  if (!giveaways.length) return <div className={styles.emptyCard}><Gift size={28} /><h3>The next giveaway is being prepared</h3><p>New rewards will appear here as soon as they are ready.</p></div>;
  return <GiveawayCollection giveaways={giveaways} />;
}

function GiveawayCollection({ giveaways }) {
  const [filter, setFilter] = useState('ALL');
  const filters = [
    { id: 'ALL', label: 'All rewards' },
    { id: 'PHYSICAL', label: 'Tech & lifestyle' },
    { id: 'DIGITAL', label: 'Gift cards & digital' },
  ];
  const visibleGiveaways = giveaways.filter((giveaway) => {
    if (filter === 'ALL') return true;
    return filter === 'PHYSICAL'
      ? giveaway.prizes.some((prize) => prize.prizeType === 'PHYSICAL')
      : giveaway.prizes.some((prize) => prize.prizeType === 'GIFT_CARD' || prize.prizeType === 'DIGITAL');
  });

  return (
    <>
      <div className={styles.collectionToolbar}>
        <div className={styles.collectionFilters} role="group" aria-label="Filter giveaways by reward type">
          {filters.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <span className={styles.resultCount}>{String(visibleGiveaways.length).padStart(2, '0')} REWARDS</span>
      </div>
      {visibleGiveaways.length
        ? <div className={styles.prizeGrid}>{visibleGiveaways.map((giveaway) => <PrizeCard key={giveaway.id} giveaway={giveaway} />)}</div>
        : <div className={styles.filteredEmpty}>No rewards in this collection just yet.</div>}
    </>
  );
}

function Hero({ active, rewardCount, statistics }) {
  return (
    <section className={styles.heroSection}>
      <div className={`container ${styles.hero}`}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}><span className={styles.liveDot} /> A NEW WAY TO WIN</span>
          <h1>Good things<br />are <span>in motion.</span></h1>
          <p>Discover a considered collection of rewards. Every entry is clear, every detail is upfront, and your next favourite thing is waiting.</p>
          <div className={styles.heroActions}>
            <a className={styles.primaryButton} href="#rewards">Explore the collection <ArrowRight size={17} /></a>
            <a className={styles.textButton} href="#how-it-works">How it works <ArrowDownRight size={16} /></a>
          </div>
          <div className={styles.heroNote}><ShieldCheck size={15} /> Transparent entries. Rewards worth looking forward to.</div>
        </div>
        <div className={styles.heroArt} aria-label={active ? 'A preview of featured VELOOP giveaway rewards' : 'Upcoming VELOOP rewards'}>
          <div className={styles.artHalo} />
          {active ? (
            <>
              <div className={styles.artCardBack}><ProductVisual type="watch" /></div>
              <div className={styles.artCardMain}>
                <div className={styles.artCardTop}><span><Sparkles size={12} /> FEATURED DROP</span><span>01 / {String(rewardCount).padStart(2, '0')}</span></div>
                <ProductVisual type={active.visual} title={active.title} large />
                <div className={styles.artCardCaption}><span>THE REWARD EDIT</span><strong>{active.title}</strong><small>One entry. A little more possibility.</small></div>
              </div>
            </>
          ) : (
            <div className={`${styles.artCardMain} ${styles.heroEmptyCard}`}>
              <span className={styles.heroEmptyIcon}><Gift size={25} /></span>
              <div className={styles.artCardCaption}><span>THE VELOOP REWARD EDIT</span><strong>Something good is on its way.</strong><small>Check back soon for the next giveaway.</small></div>
            </div>
          )}
          <div className={styles.floatingStamp}><Sparkles size={15} /><span>GOOD THINGS<br />ARE CLOSER</span></div>
          <div className={styles.artBase} />
        </div>
      </div>
      <div className={`container ${styles.heroStats}`}>
        <div><span className={styles.statIcon}><Gift size={18} /></span><span><strong>{rewardCount ? String(rewardCount).padStart(2, '0') : '—'}</strong><small>REWARDS TO EXPLORE</small></span></div>
        <div><span className={styles.statIcon}><Users size={18} /></span><span><strong>{statistics ? formatNumber(statistics.participants) : '—'}</strong><small>PARTICIPATIONS TOTAL</small></span></div>
        <div><span className={styles.statIcon}><Trophy size={18} /></span><span><strong>{statistics ? formatNumber(statistics.prizesWon) : '—'}</strong><small>PRIZES AWARDED</small></span></div>
        <div><span className={styles.statIcon}><Clock3 size={18} /></span><span><strong>{active ? <Countdown endsAt={active.endsAt} compact /> : '—'}</strong><small>NEXT DRAW CLOSES IN</small></span></div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    ['01', 'Create your account', 'Sign up and verify your email to take part.', Users],
    ['02', 'Complete activities', 'Finish eligible activities to collect giveaway entries.', Check],
    ['03', 'Build your entries', 'Complete daily activities while the giveaway is live.', TicketCheck],
    ['04', 'Wait for the draw', 'Winners are selected after the giveaway ends.', Trophy],
  ];
  return (
    <section id="how-it-works" className={`container ${styles.section} ${styles.howSection}`}>
      <div className={styles.sectionHeading}><span className={styles.eyebrow}>A CLEAR PATH, EVERY TIME</span><h2>Good things, made simple.</h2><p>No guesswork. Just a clear, considered way to explore each reward.</p></div>
      <div className={styles.stepsGrid}>{steps.map(([number, title, text, Icon]) => <article className={styles.stepCard} key={number}><span className={styles.stepNumber}>{number}</span><span className={styles.stepIcon}><Icon size={19} /></span><h3>{title}</h3><p>{text}</p>{number !== '04' && <span className={styles.stepArrow}><ArrowRight size={17} /></span>}</article>)}</div>
    </section>
  );
}

function WinnerTicker({ winners }) {
  const items = winners;
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (items.length < 2 || paused) return undefined;
    const interval = window.setInterval(() => setActiveIndex((current) => (current + 1) % items.length), 5000);
    return () => window.clearInterval(interval);
  }, [items.length, paused]);
  const winner = items[activeIndex];
  return (
    <div className={styles.winnerTicker} aria-live="polite" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
      <span className={styles.tickerIcon}><Trophy size={18} /></span>
      <span className={styles.tickerLabel}>A LITTLE JOY, SHARED</span>
      <span className={styles.tickerText}>{winner ? <><strong>{winner.userId}</strong> won <strong>{winner.prize}</strong> in {winner.event}.</> : 'Winner announcements will appear after a draw is finalized.'}</span>
    </div>
  );
}

function WinnersSection({ winners, currentWinners }) {
  const [tab, setTab] = useState('current');
  return (
    <section id="winners" className={`container ${styles.section} ${styles.winnersSection}`}>
      <div className={styles.sectionHeading}><span className={styles.eyebrow}>THE PEOPLE BEHIND THE MOMENTS</span><h2>Every reward has a story.</h2><p>Live giveaways stay live until results are finalized. We never publish a winner early.</p></div>
      <WinnerTicker winners={winners} />
      <div className={styles.winnerTabs} role="tablist" aria-label="Giveaway winner lists">
        <button type="button" role="tab" id="tab-current" aria-selected={tab === 'current'} aria-controls="panel-current" onClick={() => setTab('current')}>Current giveaway</button>
        <button type="button" role="tab" id="tab-previous" aria-selected={tab === 'previous'} aria-controls="panel-previous" onClick={() => setTab('previous')}>Previous winners</button>
      </div>
      {tab === 'current' && currentWinners.length ? (
        <div id="panel-current" className={styles.historyList} role="tabpanel" aria-labelledby="tab-current">
          {currentWinners.map((winner, index) => <article className={styles.historyRow} key={`${winner.userId}-${winner.prize}-${index}`}><span className={styles.historyAvatar}>{winner.userId?.slice(-2) ?? 'V'}</span><div className={styles.historyWho}><strong>{winner.userId ?? 'VE****'}</strong><small>{winner.event ?? 'Completed giveaway'}</small></div><div className={styles.historyPrize}><span>WON</span><strong>{winner.prize}</strong></div><span className={styles.historyDate}>{winner.date ? dateLabel(winner.date) : 'Date pending'}</span><BadgeCheck className={styles.historyCheck} size={18} /></article>)}
          <p className={styles.resultsNote}>Results are published only after each draw is finalized.</p>
        </div>
      ) : tab === 'current' ? (
        <div id="panel-current" className={styles.winnerEmpty} role="tabpanel" aria-labelledby="tab-current">
          <span><Clock3 size={22} /></span><div><strong>The giveaways are still live</strong><p>Winners will be announced here once each draw has ended and the results are finalized.</p></div><span className={styles.pendingBadge}>RESULTS PENDING</span>
        </div>
      ) : (
        <div id="panel-previous" className={styles.historyList} role="tabpanel" aria-labelledby="tab-previous">
          {winners.length ? winners.map((winner, index) => <article className={styles.historyRow} key={`${winner.userId}-${winner.prize}-${index}`}><span className={styles.historyAvatar}>{winner.userId?.slice(-2) ?? 'V'}</span><div className={styles.historyWho}><strong>{winner.userId ?? 'VE****'}</strong><small>{winner.event ?? 'Previous giveaway'}</small></div><div className={styles.historyPrize}><span>WON</span><strong>{winner.prize}</strong></div><span className={styles.historyDate}>{winner.date ? dateLabel(winner.date) : 'Date pending'}</span><BadgeCheck className={styles.historyCheck} size={18} /></article>) : <div className={styles.emptyCard}><Trophy size={25} /><h3>No previous winners yet</h3><p>Winners will appear here after completed giveaways.</p></div>}
        </div>
      )}
    </section>
  );
}

function TrustSection() {
  const items = [
    [ShieldCheck, 'The details are up front', 'Every activity, entry count and draw date is displayed before you take part.'],
    [LockKeyhole, 'Your claim stays private', 'Claim details are submitted securely and are never part of public winner lists.'],
    [HeartHandshake, 'A fairer experience', 'Activity entries are server-recorded and the draw happens only after the giveaway ends.'],
  ];
  return <section className={styles.trustBand}><div className={`container ${styles.trustInner}`}><div className={styles.trustIntro}><span className={styles.eyebrow}>THE VELOOP PROMISE</span><h2>Thoughtful by design.<br />Transparent by default.</h2></div><div className={styles.trustItems}>{items.map(([Icon, title, text]) => <article key={title}><Icon size={20} /><div><strong>{title}</strong><p>{text}</p></div></article>)}</div></div></section>;
}

function FAQSection() {
  const [open, setOpen] = useState(0);
  return <section className={`container ${styles.section} ${styles.faqSection}`}><div className={styles.faqIntro}><span className={styles.eyebrow}>THE LITTLE DETAILS</span><h2>A few good questions.</h2><p>Something on your mind? Here are the details most people ask about.</p></div><div className={styles.faqList}>{giveawayFAQs.map((item, index) => <article className={styles.faqItem} key={item.question}><button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}><span>{item.question}</span><ChevronDown size={18} /></button>{open === index && <p>{item.answer}</p>}</article>)}</div></section>;
}

function RulesSection() {
  const [open, setOpen] = useState(false);
  return <section className={`container ${styles.rulesSection}`}><button type="button" className={styles.rulesToggle} aria-expanded={open} onClick={() => setOpen(!open)}><span><span className={styles.rulesIcon}><ShieldCheck size={18} /></span><span><strong>Giveaway rules &amp; guidelines</strong><small>Eligibility · entry rules · winner selection · prize claims</small></span></span><ChevronDown size={18} /></button>{open && <div className={styles.rulesContent}><p>Review the official terms shown on each giveaway before participating. They include eligibility, entry fees, draw information and claim deadlines.</p><ul><li>Only eligible, signed-in accounts may participate.</li><li>Participation limits and entry costs are specified in each giveaway’s rules.</li><li>Giveaway status and entry costs are verified by the server; a countdown display does not determine the official draw.</li><li>Winners are published only after an authorized draw is finalized.</li><li>Prize claims must be submitted within the deadline displayed by the event. Collect only information necessary to fulfill that prize.</li><li>Refund, eligibility, disqualification and dispute policies are described in the official event terms.</li></ul></div>}</section>;
}

function AdminDashboard({ user, onLogout }) {
  const [giveaways, setGiveaways] = useState([]);
  const [claims, setClaims] = useState([]);
  const [fraudEvents, setFraudEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [claimDetails, setClaimDetails] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [giveawayResult, claimResult, fraudResult] = await Promise.all([
        apiRequest('/api/admin/giveaways'),
        apiRequest('/api/admin/claims'),
        apiRequest('/api/admin/fraud-events'),
      ]);
      setGiveaways(giveawayResult.giveaways);
      setClaims(claimResult.claims);
      setFraudEvents(fraudResult.events);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!user || user.role !== 'ADMIN') {
    return <><Navigation user={user} onLogout={onLogout} /><main className={`container ${styles.adminPage}`}><div className={styles.emptyCard}><ShieldCheck size={25} /><h2>Admin access required</h2><p>Sign in with an authorized development admin account to manage giveaways and prize claims.</p><Link className={styles.primaryButton} to="/login">Go to login <ArrowRight size={16} /></Link></div></main><Footer /></>;
  }

  async function createGiveaway(event) {
    event.preventDefault();
    setBusy('create');
    setError('');
    setNotice('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    const start = new Date(fields.startsAt);
    const end = new Date(fields.endsAt);
    const title = String(fields.title).trim();
    let prizes;
    let activities;
    try {
      prizes = String(fields.prizesJson).trim() ? JSON.parse(String(fields.prizesJson)) : undefined;
      if (prizes !== undefined && !Array.isArray(prizes)) throw new Error('Prize configuration must be a JSON array.');
      activities = String(fields.activitiesJson).trim() ? JSON.parse(String(fields.activitiesJson)) : undefined;
      if (activities !== undefined && !Array.isArray(activities)) throw new Error('Activity configuration must be a JSON array.');
    } catch (requestError) {
      setError(requestError instanceof SyntaxError ? 'Prize and activity configuration must be valid JSON.' : requestError.message);
      setBusy('');
      return;
    }
    const configuration = {
      eventId: String(fields.eventId).trim(),
      slug: String(fields.slug).trim().toLowerCase(),
      title,
      label: 'ADMIN CREATED',
      description: String(fields.description).trim(),
      descriptionLong: String(fields.description).trim(),
      visual: fields.visual,
      value: String(fields.value).trim(),
      prizeType: fields.prizeType,
      status: start <= new Date() ? 'ACTIVE' : 'UPCOMING',
      winnerCount: Number(fields.winnerCount),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      drawAt: end.toISOString(),
      eligibility: 'Eligible accounts as defined in the official event terms.',
      rules: ['Complete eligible activities to earn entries.', 'Entries are assigned to your account and used in the authorized draw.', 'Review the official event terms before participating.'],
      claimDeadlineDays: 7,
      ...(prizes ? { prizes } : {}),
      ...(activities ? { activities } : {}),
    };
    try {
      await apiRequest('/api/admin/giveaways', { method: 'POST', body: JSON.stringify(configuration) });
      form.reset();
      setNotice(`${title} was created.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function creditDemoWallet(event) {
    event.preventDefault();
    setBusy('wallet-credit');
    setError('');
    setNotice('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    try {
      await apiRequest('/api/admin/wallets/credits', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          email: String(fields.email).trim(),
          currency: fields.currency,
          amount: Number(fields.amount),
          reason: String(fields.reason).trim(),
        }),
      });
      form.reset();
      setNotice('Wallet credits issued and recorded in the audit ledger.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function reverseDemoWalletEntry(event) {
    event.preventDefault();
    setBusy('wallet-reversal');
    setError('');
    setNotice('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    try {
      const result = await apiRequest(`/api/admin/sandbox-wallet-transactions/${encodeURIComponent(String(fields.transactionId).trim())}/reversal`, {
        method: 'POST',
        body: JSON.stringify({ reason: String(fields.reason).trim() }),
      });
      form.reset();
      setNotice(result.replayed ? 'This entry was already reversed.' : 'The entry was reversed with a compensating ledger transaction.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function updateGiveaway(giveaway, status) {
    const key = `giveaway:${giveaway.id}`;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/giveaways/${encodeURIComponent(giveaway.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`${giveaway.title} moved to ${status.toLowerCase()}.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function drawWinners(giveaway) {
    const key = `draw:${giveaway.id}`;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest(`/api/admin/giveaways/${encodeURIComponent(giveaway.id)}/select-winners`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice(`${result.winners.length} winner${result.winners.length === 1 ? '' : 's'} finalized for ${giveaway.title}.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function inspectClaim(claim) {
    setBusy(`claim:${claim.id}`);
    setError('');
    try {
      const result = await apiRequest(`/api/admin/claims/${encodeURIComponent(claim.id)}`);
      setClaimDetails(result.claim);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function updateClaim(claim, status) {
    setBusy(`claim:${claim.id}`);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/claims/${encodeURIComponent(claim.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Claim status updated to ${status.toLowerCase()}.`);
      await load();
      if (claimDetails?.id === claim.id) {
        setClaimDetails((current) => current ? { ...current, status } : current);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function reviewFraudEvent(fraudEvent, status) {
    setBusy(`fraud:${fraudEvent.id}`);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/fraud-events/${encodeURIComponent(fraudEvent.id)}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Fraud signal marked ${status.toLowerCase()}. No automatic account ban was applied.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  const slugFromTitle = (event) => {
    const title = event.currentTarget.value;
    const form = event.currentTarget.form;
    const slug = form?.elements.namedItem('slug');
    if (slug && !slug.dataset.edited) {
      slug.value = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
  };

  return <>
    <Navigation user={user} onLogout={onLogout} />
    <main className={`container ${styles.adminPage}`}>
      <header className={styles.adminHeader}>
        <div><span className={styles.eyebrow}>VELOOP REWARDS · ADMIN</span><h1>Admin dashboard</h1><p>Manage giveaways, finalize eligible draws, and process private prize claims.</p></div>
        <button className={styles.secondaryButton} type="button" onClick={load} disabled={loading}>Refresh data</button>
      </header>
      <div className={styles.adminWarning}><ShieldCheck size={18} /><p>{user.demo ? 'Development wallet credits have no cash value or withdrawal. Production issuance is controlled by the server configuration.' : 'Wallet units are internal credits with no cash value or withdrawal. Issuance is controlled by the server configuration.'}</p></div>
      {error && <p className={styles.adminMessageError} role="alert">{error}</p>}
      {notice && <p className={styles.adminMessageSuccess} role="status">{notice}</p>}

      <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>EVENT MANAGEMENT</span><h2>Giveaways</h2></div></div>
        {loading ? <LoadingState /> : giveaways.length ? <div className={styles.adminTableWrap}><table className={styles.adminTable}><thead><tr><th>Giveaway</th><th>Status</th><th>Entries</th><th>Draw / action</th></tr></thead><tbody>
          {giveaways.map((giveaway) => {
            const ended = new Date(giveaway.endsAt).getTime() <= Date.now();
            const canActivate = giveaway.status === 'UPCOMING' && new Date(giveaway.startsAt).getTime() <= Date.now() && !ended;
            const canEnd = giveaway.status === 'ACTIVE' && ended;
            return <tr key={giveaway.id}>
                      <td><strong>{giveaway.title}</strong><small>{giveaway.id} · {giveaway.prizes.length} prize tiers</small></td>
              <td><span className={styles.adminStatus}>{ended && giveaway.status === 'ACTIVE' ? 'ENDED · ACTION REQUIRED' : giveaway.status}</span></td>
              <td>{formatNumber(giveaway.participants)}<small>{giveaway.winners} planned winner{giveaway.winners === 1 ? '' : 's'}</small></td>
              <td><div className={styles.adminActions}>
                {canActivate && <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => updateGiveaway(giveaway, 'ACTIVE')}>Activate</button>}
                {canEnd && <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => updateGiveaway(giveaway, 'ENDED')}>End giveaway</button>}
                {ended && !giveaway.winnersFinalized && <button className={styles.primaryButton} type="button" disabled={Boolean(busy)} onClick={() => drawWinners(giveaway)}>{busy === `draw:${giveaway.id}` ? 'Drawing…' : 'Finalize draw'}</button>}
                {giveaway.winnersFinalized && <span className={styles.joinedNote}><Check size={14} /> Results finalized</span>}
                {giveaway.status === 'ENDED' && giveaway.winnersFinalized && <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => updateGiveaway(giveaway, 'ARCHIVED')}>Archive</button>}
              </div></td>
            </tr>;
          })}
        </tbody></table></div> : <div className={styles.emptyCard}>No giveaways found.</div>}
      </section>

      <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>ADMINISTRATIVE WALLET OPERATION</span><h2>Issue wallet credits</h2></div></div>
        <p className={styles.adminWalletNotice}>Credits cannot be transferred, deposited, withdrawn, or redeemed. Every issuance requires a reason and is recorded in the audit ledger.</p>
        <form className={styles.adminWalletCreditForm} onSubmit={creditDemoWallet}>
          <label>Account email<input name="email" type="email" required maxLength={254} placeholder="user@example.com" /></label>
          <label>Currency<select name="currency"><option value="VES">VEs</option><option value="SVES">SVEs</option><option value="TOKENS">Tokens</option></select></label>
          <label>Credits<input name="amount" type="number" min="1" max="100000000" step="1" required /></label>
          <label>Reason<input name="reason" required maxLength={160} placeholder="Test scenario" /></label>
          <button className={styles.primaryButton} type="submit" disabled={Boolean(busy)}>{busy === 'wallet-credit' ? 'Issuing…' : 'Issue credits'} <ArrowRight size={15} /></button>
        </form>
      </section>

      <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>PRIVATE · REVIEW SIGNALS ONLY</span><h2>Participation review</h2></div></div>
        <p className={styles.adminWalletNotice}>Shared device signals block only that entry attempt pending review; they do not automatically ban an account. No raw device identifiers are stored or shown here.</p>
        {loading ? <LoadingState /> : fraudEvents.length ? <div className={styles.adminTableWrap}><table className={styles.adminTable}><thead><tr><th>Account / event</th><th>Signal</th><th>Review status</th><th>Actions</th></tr></thead><tbody>
          {fraudEvents.map((fraudEvent) => <tr key={fraudEvent.id}>
            <td><strong>{fraudEvent.userId}</strong><small>{fraudEvent.giveaway} · {dateLabel(fraudEvent.createdAt)}</small></td>
            <td><strong>{fraudEvent.action} · risk {fraudEvent.riskScore}</strong><small>{fraudEvent.reason}</small></td>
            <td><span className={styles.adminStatus}>{fraudEvent.reviewStatus}</span></td>
            <td><div className={styles.adminActions}>
              {fraudEvent.reviewStatus === 'OPEN' && <>
                <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => reviewFraudEvent(fraudEvent, 'REVIEWED')}>Mark reviewed</button>
                <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => reviewFraudEvent(fraudEvent, 'ESCALATED')}>Escalate</button>
              </>}
            </div></td>
          </tr>)}
        </tbody></table></div> : <div className={styles.emptyCard}><ShieldCheck size={22} /><h3>No open participation signals</h3><p>Signals requiring review will be listed here.</p></div>}
      </section>

      {user.demo && <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>DEVELOPMENT ONLY · AUDIT PRESERVED</span><h2>Reverse a demo entry</h2></div></div>
        <p className={styles.adminWalletNotice}>This adds a compensating wallet transaction, marks the entry ineligible, and is unavailable after winner selection. Use the transaction ID shown in the participant’s wallet history.</p>
        <form className={styles.adminWalletCreditForm} onSubmit={reverseDemoWalletEntry}>
          <label>Debit transaction ID<input name="transactionId" required minLength={24} maxLength={24} pattern="[a-fA-F0-9]{24}" placeholder="24-character transaction ID" /></label>
          <label className={styles.adminWalletReason}>Reason<input name="reason" required maxLength={160} placeholder="Approved test correction" /></label>
          <button className={styles.secondaryButton} type="submit" disabled={Boolean(busy)}>{busy === 'wallet-reversal' ? 'Reversing…' : 'Reverse demo entry'}</button>
        </form>
      </section>}

      <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>NEW REWARD</span><h2>Create a giveaway</h2></div></div>
        <form className={styles.adminForm} onSubmit={createGiveaway}>
          <label>Event ID<input name="eventId" required maxLength={80} placeholder="GW-2026-001" /></label>
          <label>Title<input name="title" required maxLength={140} onChange={slugFromTitle} /></label>
          <label>URL slug<input name="slug" required minLength={2} maxLength={100} onInput={(event) => { event.currentTarget.dataset.edited = 'true'; }} /></label>
          <label>Short description<input name="description" required maxLength={500} /></label>
          <label>Reward value<input name="value" required maxLength={80} placeholder="Prize value" /></label>
          <label>Visual<select name="visual"><option value="phone">Phone</option><option value="watch">Watch</option><option value="audio">Audio</option><option value="voucher">Voucher</option></select></label>
          <label>Prize type<select name="prizeType"><option value="PHYSICAL">Physical</option><option value="GIFT_CARD">Gift card</option><option value="DIGITAL">Digital</option></select></label>
          <label>Winners<input name="winnerCount" type="number" min="1" max="1000" required /></label>
          <label className={styles.adminPrizeJson}>Prize tiers (optional JSON array)<textarea name="prizesJson" rows="5" maxLength="12000" placeholder={'[{"prizeId":"phone","position":1,"name":"Phone","description":"Grand prize","visual":"phone","value":"Sample","prizeType":"PHYSICAL","winnerCount":1}]'} /></label>
          <label className={styles.adminPrizeJson}>Entry activities (optional JSON array)<textarea name="activitiesJson" rows="5" maxLength="12000" placeholder={'[{"activityId":"complete-profile","title":"Complete your profile","description":"Verify your account details.","entries":2,"type":"PROFILE_COMPLETION"},{"activityId":"daily-check-in","title":"Daily check-in","description":"Check in each UTC day.","entries":1,"type":"DAILY_CHECK_IN"}]'} /></label>
          <label>Starts<input name="startsAt" type="datetime-local" required /></label>
          <label>Ends<input name="endsAt" type="datetime-local" required /></label>
          <div className={styles.adminFormFooter}><p>Confirm prize fulfillment, eligibility, entry activities, and official rules before publishing.</p><button className={styles.primaryButton} type="submit" disabled={Boolean(busy)}>{busy === 'create' ? 'Creating…' : 'Create giveaway'} <ArrowRight size={16} /></button></div>
        </form>
      </section>

      <section className={styles.adminSection}>
        <div className={styles.adminSectionHeading}><div><span className={styles.eyebrow}>PRIVATE WINNER DATA</span><h2>Prize claims</h2></div></div>
        {loading ? <LoadingState /> : claims.length ? <div className={styles.adminTableWrap}><table className={styles.adminTable}><thead><tr><th>Giveaway</th><th>Submitted</th><th>Status</th><th>Admin actions</th></tr></thead><tbody>
          {claims.map((claim) => <tr key={claim.id}>
            <td><strong>{claim.giveaway}</strong><small>{claim.eventId ?? claim.id}</small></td>
            <td>{dateLabel(claim.submittedAt)}</td>
            <td><span className={styles.adminStatus}>{claim.status}</span></td>
            <td><div className={styles.adminActions}>
              <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => inspectClaim(claim)}>{busy === `claim:${claim.id}` ? 'Loading…' : 'View private details'}</button>
              {claim.status === 'SUBMITTED' && <button className={styles.secondaryButton} type="button" disabled={Boolean(busy)} onClick={() => updateClaim(claim, 'PROCESSING')}>Mark processing</button>}
              {claim.status === 'PROCESSING' && <button className={styles.primaryButton} type="button" disabled={Boolean(busy)} onClick={() => updateClaim(claim, 'COMPLETED')}>Mark completed</button>}
            </div></td>
          </tr>)}
        </tbody></table></div> : <div className={styles.emptyCard}><Gift size={22} /><h3>No submitted claims</h3><p>Eligible winners’ claims will appear here after submission.</p></div>}
      </section>
    </main>
    <Footer />
    {claimDetails && <Dialog title="AUTHORIZED ADMIN · PRIVATE CLAIM" labelledBy="admin-claim-title" onClose={() => setClaimDetails(null)}><h2 id="admin-claim-title">Claim details</h2><p className={styles.modalDesc}>Access is restricted and audited. Use these details only to fulfill this winner’s prize.</p><dl className={styles.adminClaimDetails}>{Object.entries(claimDetails.details).map(([field, value]) => <div key={field}><dt>{field}</dt><dd>{value}</dd></div>)}</dl><p className={styles.demoNote}>Current status: {claimDetails.status}</p><div className={styles.modalActions}><button className={styles.secondaryButton} type="button" onClick={() => setClaimDetails(null)}>Close</button>{claimDetails.status === 'SUBMITTED' && <button className={styles.primaryButton} type="button" onClick={() => updateClaim({ id: claimDetails.id }, 'PROCESSING')}>Mark processing</button>}{claimDetails.status === 'PROCESSING' && <button className={styles.primaryButton} type="button" onClick={() => updateClaim({ id: claimDetails.id }, 'COMPLETED')}>Mark completed</button>}</div></Dialog>}
  </>;
}

function WalletPage({ user, onLogout }) {
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/api/wallet')
      .then((result) => { if (!cancelled) setWallet(result.wallet); })
      .catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  if (!user) return <Navigate to="/login" replace />;
  return <>
    <Navigation user={user} onLogout={onLogout} />
    <main className={`container ${styles.walletPage}`}>
      <header className={styles.walletHeader}>
        <div>
          <span className={styles.eyebrow}><WalletCards size={14} /> INTERNAL REWARDS WALLET</span>
          <h1>Your wallet.</h1>
          <p>Track your internal credits and giveaway entries.</p>
        </div>
        <span className={styles.walletStatus}><span /> Not real value · No cash withdrawals</span>
      </header>
      <div className={styles.walletWarning} role="note">
        <ShieldCheck size={18} />
        <p>These internal reward credits have no cash value and cannot be transferred, deposited, or withdrawn.</p>
      </div>
      {error && <div className={styles.walletError} role="alert">{error}</div>}
      {loading ? <LoadingState /> : wallet && <>
        <section className={styles.walletBalances} aria-label="Wallet balances">
          {Object.entries(currencyLabels).map(([currency, label]) => (
            <article className={styles.walletBalanceCard} key={currency}>
              <span>{label}</span>
              <strong>{formatNumber(wallet.balances[currency] ?? 0)}</strong>
              <small>Credits · no cash value</small>
            </article>
          ))}
        </section>
        <section className={styles.walletLedger}>
          <div className={styles.walletLedgerHeading}>
            <div><span className={styles.eyebrow}>ACCOUNT ACTIVITY</span><h2>Transaction history</h2></div>
            <span>{wallet.transactions.length} recent transactions</span>
          </div>
          {wallet.transactions.length ? (
            <div className={styles.walletTransactionList}>
              {wallet.transactions.map((transaction) => {
                const isDebit = transaction.type === 'GIVEAWAY_DEBIT';
                const isReversal = transaction.type === 'REVERSAL';
                const label = isDebit ? 'Giveaway entry' : isReversal ? 'Giveaway entry reversal' : transaction.type === 'LEGACY_MIGRATION' ? 'Balance migration' : transaction.type === 'ADMIN_CREDIT' ? 'Wallet credit' : 'Account credit';
                return <article className={styles.walletTransaction} key={transaction.id}>
                  <span className={`${styles.walletTransactionIcon} ${isDebit ? styles.walletDebitIcon : ''}`}>{isDebit ? <TicketCheck size={17} /> : <Gift size={17} />}</span>
                  <span className={styles.walletTransactionDescription}>
                    <strong>{label}</strong>
                    <small>{transaction.referenceId ?? 'Internal project wallet'} · {dateLabel(transaction.createdAt)} · Tx {transaction.id}</small>
                  </span>
                  <strong className={isDebit ? styles.walletDebitAmount : styles.walletCreditAmount}>
                    {isDebit ? '−' : '+'}{formatNumber(transaction.amount)} {currencyLabels[transaction.currency] ?? transaction.currency}
                  </strong>
                </article>;
              })}
            </div>
          ) : <div className={styles.walletEmpty}><Gift size={20} /><p>No wallet activity yet.</p></div>}
        </section>
      </>}
    </main>
    <Footer />
  </>;
}

function Footer() {
  return <footer className={styles.footer}><div className="container"><div className={styles.footerTop}><Link to="/" className={styles.brand}><span className={styles.brandMark}>v</span><span>VELOOP<span className={styles.brandSub}>rewards</span></span></Link><p>Good things, thoughtfully shared.</p><span className={styles.supportNote}>Official support details will be added before launch.</span></div><div className={styles.footerBottom}><span>© 2026 VELOOP Rewards</span><span>Made for moments that matter.</span></div></div></footer>;
}

function LoadingState() {
  return <div className={styles.loaderPage} role="status"><span className={styles.loaderGift}><Gift size={25} /></span><strong>Bringing your rewards closer</strong><span>Checking the latest giveaways…</span><span className={styles.loaderBar}><i /></span></div>;
}

function ErrorState({ message, reload }) {
  return <div className={styles.emptyCard}><span className={styles.errorIcon}><X size={22} /></span><h3>We couldn't load the giveaways</h3><p>{message}</p><button className={styles.secondaryButton} type="button" onClick={reload}>Try again <ArrowRight size={15} /></button></div>;
}

function HomePage({ user, onLogout }) {
  const { giveaways, previousWinners, currentWinners, statistics, state, message, reload } = useGiveaways();
  const active = giveaways.find((item) => item.status === 'ACTIVE') ?? giveaways.find((item) => item.status === 'UPCOMING');
  return <><Navigation user={user} onLogout={onLogout} /><main><Hero active={state === 'ready' ? active : undefined} rewardCount={state === 'ready' ? giveaways.length : 0} statistics={state === 'ready' ? statistics : null} /><section id="rewards" className={`container ${styles.section} ${styles.rewardsSection}`}><div className={styles.rewardsHeading}><div><span className={styles.eyebrow}>THE REWARD COLLECTION</span><h2>Something good is waiting.</h2><p>Explore every detail before you decide. Entry fees are always shown up front.</p></div><span className={styles.collectionLabel}><span className={styles.liveDot} /> {state === 'ready' ? `${giveaways.length} REWARDS IN THIS EDIT` : 'GIVEAWAYS'}</span></div>{state === 'loading' ? <div className={styles.cardSkeletonGrid} aria-label="Loading giveaways"><span /><span /><span /></div> : state === 'error' ? <ErrorState message={message} reload={reload} /> : <GiveawaysGrid giveaways={giveaways} />}</section><HowItWorks /><WinnersSection winners={previousWinners} currentWinners={currentWinners} /><TrustSection /><FAQSection /><RulesSection /></main><Footer /></>;
}

function Dialog({ title, children, onClose, labelledBy }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    dialogRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [onClose]);
  return <div className={styles.modalBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section ref={dialogRef} tabIndex={-1} className={styles.modalPanel} role="dialog" aria-modal="true" aria-labelledby={labelledBy}><button type="button" className={styles.modalClose} onClick={onClose} aria-label="Close"><X size={19} /></button><span className={styles.modalKicker}>{title}</span>{children}</section></div>;
}

function LegacyGiveawayDetails({ user, onUserChange }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [giveaway, setGiveaway] = useState(null);
  const [status, setStatus] = useState('loading');
  const [myStatus, setMyStatus] = useState(null);
  const [error, setError] = useState('');
  const [activityBusy, setActivityBusy] = useState('');
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimSent, setClaimSent] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [showTerms, setShowTerms] = useState(false);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderNotice, setReminderNotice] = useState('');
  const reminderKey = `veloop-giveaway-reminder:${slug}`;
  useEffect(() => {
    setReminderOn(localStorage.getItem(reminderKey) === 'true');
    setReminderNotice('');
  }, [reminderKey]);
  const refreshGiveaway = useCallback(async () => {
    try {
      const result = await apiRequest(`/api/giveaways/slug/${encodeURIComponent(slug)}`);
      setGiveaway(result.giveaway);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [slug]);
  useEffect(() => {
    let cancelled = false;
    Promise.all([apiRequest(`/api/giveaways/slug/${encodeURIComponent(slug)}`), user ? apiRequest(`/api/giveaways/${encodeURIComponent(slug)}/my-status`).catch(() => null) : Promise.resolve(null)])
      .then(([result, userResult]) => { if (!cancelled) { setGiveaway(result.giveaway); setMyStatus(userResult); setStatus('ready'); } })
      .catch((requestError) => { if (!cancelled) { setError(requestError.message); setStatus('error'); } });
    return () => { cancelled = true; };
  }, [slug, user]);
  const isParticipating = Boolean(myStatus?.participating);
  const isEnded = giveaway?.status === 'ENDED';
  const isUpcoming = giveaway?.status === 'UPCOMING';
  const activities = giveaway
    ? giveaway.activities.map((activity) => ({
      ...activity,
      completed: Boolean(myStatus?.activities?.find((statusActivity) => statusActivity.activityId === activity.activityId)?.completed),
    }))
    : [];

  function toggleReminder() {
    try {
      if (reminderOn) localStorage.removeItem(reminderKey);
      else localStorage.setItem(reminderKey, 'true');
      setReminderOn(!reminderOn);
      setReminderNotice(reminderOn
        ? 'This browser reminder has been removed.'
        : 'Reminder saved in this browser. Push or email notifications are not configured.');
    } catch {
      setReminderNotice('This browser could not save a reminder. You can return to this page to check the start time.');
    }
  }

  async function completeActivity(activity) {
    if (!user) {
      navigate('/login');
      return;
    }
    setActivityBusy(activity.activityId);
    setError('');
    try {
      await apiRequest(`/api/giveaways/${encodeURIComponent(giveaway.id)}/activities/${encodeURIComponent(activity.activityId)}/complete`, { method: 'POST', body: JSON.stringify({}) });
      const [statusResult, giveawayResult] = await Promise.all([
        apiRequest(`/api/giveaways/${encodeURIComponent(giveaway.id)}/my-status`),
        apiRequest(`/api/giveaways/slug/${encodeURIComponent(slug)}`),
      ]);
      setMyStatus(statusResult);
      setGiveaway(giveawayResult.giveaway);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setActivityBusy('');
    }
  }

  async function submitClaim(event) {
    event.preventDefault();
    setClaimBusy(true);
    setClaimError('');
    const formData = new FormData(event.currentTarget);
    const details = Object.fromEntries(formData.entries());
    try {
      await apiRequest(`/api/giveaways/${encodeURIComponent(giveaway.id)}/claim`, { method: 'POST', body: JSON.stringify(details) });
      setClaimSent(true);
    } catch (requestError) { setClaimError(requestError.message); } finally { setClaimBusy(false); }
  }

  if (status === 'loading') return <><Navigation user={user} /><LoadingState /></>;
  if (status === 'error') return <><Navigation user={user} /><main className={`container ${styles.detailError}`}><Link className={styles.backLink} to="/"><ArrowLeft size={16} /> Giveaway home</Link><ErrorState message={error} reload={() => window.location.reload()} /></main><Footer /></>;
  if (!giveaway) return <Navigate to="/" replace />;
  return <>
    <Navigation user={user} />
    <main>
      <section className={styles.detailHero}><div className={`container ${styles.detailHeroInner}`}><div className={styles.detailCopy}><Link className={styles.backLink} to="/"><ArrowLeft size={16} /> Giveaway home</Link><span className={styles.eyebrow}>{giveaway.label}</span><StatusPill status={giveaway.status} /><h1>Win a<br /><span>{giveaway.title}</span></h1><p>{giveaway.description} Review the entry fee and details, then decide if this one is for you.</p><div className={styles.detailCountdown}><span><Clock3 size={16} /> {isEnded ? 'GIVEAWAY ENDED' : isUpcoming ? 'GIVEAWAY STARTS SOON' : 'DRAW CLOSES IN'}</span>{!isEnded && <Countdown endsAt={isUpcoming ? giveaway.startsAt : giveaway.endsAt} onExpire={refreshGiveaway} />}</div><div className={styles.detailButtonRow}>{isUpcoming ? <button className={styles.primaryButton} type="button" onClick={toggleReminder}>{reminderOn ? 'Reminder saved' : 'Remind me'} <ArrowRight size={17} /></button> : isEnded ? <button className={styles.primaryButton} type="button" onClick={() => navigate('/#winners')}>View winners <ArrowRight size={17} /></button> : <button className={styles.primaryButton} type="button" disabled={isParticipating} onClick={handleEntry}>{joinLabel} <ArrowRight size={17} /></button>}{user && !enoughBalance && !isParticipating && !isEnded && !isUpcoming && <span className={styles.balanceHint}>Balance {formatNumber(available)} {currencyName} · need {formatNumber(giveaway.fee.amount - available)} more</span>}</div>{reminderNotice && <span className={styles.balanceHint} role="status">{reminderNotice}</span>}{isParticipating && <span className={styles.joinedNote}><Check size={16} /> Your participation has been recorded.</span>}{!user && <span className={styles.balanceHint}>Log in to securely check your balance and participate.</span>}{error && <span className={styles.inlineError} role="alert">{error}</span>}</div><div className={styles.detailVisualWrap}><ProductVisual type={giveaway.visual} title={giveaway.title} large /><span className={styles.detailValue}>{giveaway.value}<small>FEATURED REWARD</small></span></div></div></section>
      <section className={`container ${styles.detailContent}`}><div className={styles.detailMain}><div className={styles.detailCard}><div className={styles.detailCardHeading}><span className={styles.eyebrow}>THE IMPORTANT DETAILS</span><h2>Everything, up front.</h2></div><div className={styles.detailFacts}><div><span>Entry fee</span><strong>{formatFee(giveaway.fee)}</strong></div><div><span>Number of winners</span><strong>{giveaway.winners}</strong></div><div><span>Participants</span><strong>{formatNumber(giveaway.participants)}</strong></div><div><span>Draw date</span><strong>{dateLabel(giveaway.drawDate)}</strong></div></div>{user && <div className={`${styles.balanceBox} ${enoughBalance ? styles.balanceEnough : styles.balanceShort}`}><span>{enoughBalance ? <Check size={16} /> : <Clock3 size={16} />}</span><span><strong>Your balance: {formatNumber(available)} {currencyName}</strong><small>{enoughBalance ? 'You have enough for this entry.' : `You need ${formatNumber(Math.max(0, giveaway.fee.amount - available))} more ${currencyName} to participate.`}</small></span></div>}<div className={styles.policyNote}><ShieldCheck size={17} /><span>Participation is confirmed only after you review and accept the entry fee. The server checks your balance and records one entry per giveaway.</span></div></div>
        <div className={styles.detailCard}><span className={styles.eyebrow}>ABOUT THE PRIZES</span><h2>Every reward in this giveaway.</h2><div className={styles.prizeAwardList}>{giveaway.prizes.map((prize) => <article className={styles.prizeAward} key={prize.prizeId}><ProductVisual type={prize.visual} title={prize.name} /><div><span className={styles.eyebrow}>PRIZE {String(prize.position).padStart(2, '0')} · {prize.winnerCount} {prize.winnerCount === 1 ? 'WINNER' : 'WINNERS'}</span><h3>{prize.name}</h3><p>{prize.description}</p><small>{prize.value} · {prize.prizeType.replace('_', ' ')}</small></div></article>)}</div><div className={styles.aboutTags}><span><TicketCheck size={14} /> One entry includes eligibility for all listed prize tiers</span><span><Clock3 size={14} /> Claim within {giveaway.claimDeadlineDays} days</span></div></div>
        <div className={styles.detailCard}><span className={styles.eyebrow}>A SIMPLE, CLEAR PROCESS</span><h2>How this giveaway works.</h2><ol className={styles.detailSteps}><li><span>01</span>Review the reward, eligibility and entry amount.</li><li><span>02</span>Check your balance in the required currency.</li><li><span>03</span>Confirm your participation; the server records it once.</li><li><span>04</span>Winners are announced after the draw is finalized.</li><li><span>05</span>If selected, submit only the details needed to claim.</li></ol></div>
        <div className={styles.detailCard}><span className={styles.eyebrow}>THE TERMS, CLEARLY STATED</span><h2>Giveaway terms &amp; conditions.</h2><div className={styles.detailFacts}><div><span>Eligibility</span><strong>{giveaway.eligibility}</strong></div><div><span>Entry requirement</span><strong>{formatFee(giveaway.fee)} · one per account</strong></div><div><span>Giveaway duration</span><strong>{dateLabel(giveaway.startsAt)} – {dateLabel(giveaway.endsAt)}</strong></div><div><span>Winner selection</span><strong>Authorized draw after giveaway ends</strong></div><div><span>Claim deadline</span><strong>{giveaway.claimDeadlineDays} days after announcement</strong></div><div><span>Refund policy</span><strong>Confirm the official VELOOP policy before launch</strong></div></div><button className={styles.rulesToggle} type="button" aria-expanded={showTerms} onClick={() => setShowTerms(!showTerms)}><span><strong>Important information &amp; event rules</strong></span><ChevronDown size={18} /></button>{showTerms && <div className={styles.rulesContent}>{giveaway.rules.map((rule) => <p key={rule}>{rule}</p>)}<p>Suspicious or abusive activity may be reviewed under the platform’s finalized rules. Review official eligibility, prize fulfillment and refund terms before participating.</p></div>}</div>
        {isParticipating && <div className={`${styles.balanceBox} ${styles.balanceEnough}`}><span><Check size={16} /></span><span><strong>Your entry: 1</strong><small>Participation recorded for this giveaway. Entry fee: {formatFee(giveaway.fee)}.</small></span></div>}
        {myStatus?.isWinner && <div className={styles.winnerClaimCard}><span className={styles.claimIcon}><Trophy size={22} /></span><div><span className={styles.eyebrow}>A MOMENT JUST FOR YOU</span><h2>Congratulations — you won {myStatus.winner?.prize ?? 'a prize'}!</h2><p>{myStatus.winner?.prize} · claim by {myStatus.winner?.claimDeadline ? dateLabel(myStatus.winner.claimDeadline) : 'the displayed deadline'}. Your details remain private.</p>{myStatus.claimStatus === 'EXPIRED' ? <span className={styles.balanceHint}>The claim window for this prize has ended.</span> : claimSent || myStatus.claimStatus ? <span className={styles.joinedNote}><Check size={15} /> {myStatus.claimStatus === 'COMPLETED' ? 'Prize delivered.' : myStatus.claimStatus === 'PROCESSING' ? 'Your claim is being processed.' : 'Claim submitted. Our team will review it.'}</span> : <button className={styles.primaryButton} type="button" onClick={() => setClaimOpen(true)}>Claim your prize <ArrowRight size={16} /></button>}</div></div>}
        {isEnded && myStatus?.participating && myStatus.winnersFinalized && !myStatus.isWinner && <div className={styles.nonWinnerCard}><span className={styles.claimIcon}><HeartHandshake size={22} /></span><div><span className={styles.eyebrow}>THANK YOU FOR TAKING PART</span><h2>The draw is complete.</h2><p>Your entry wasn’t selected this time. See the finalized winners or explore other rewards.</p><Link className={styles.secondaryButton} to="/#winners">View winners <ArrowRight size={15} /></Link></div></div>}
      </div><aside className={styles.detailAside}><div className={styles.stickyJoin}><span className={styles.eyebrow}>YOUR ENTRY, YOUR CALL</span><h3>{isParticipating ? 'You’re in.' : 'Interested in this one?'}</h3><p>{isParticipating ? 'Your participation has been recorded. One entry per user for this giveaway.' : 'Take a moment to review the fee and rules before you confirm.'}</p><div className={styles.asideFee}><span>ENTRY FEE</span><strong>{formatFee(giveaway.fee)}</strong></div><div className={styles.asideFee}><span>YOUR BALANCE</span><strong>{user ? `${formatNumber(available)} ${currencyName}` : 'Log in to check'}</strong></div>{isUpcoming ? <button className={styles.primaryButton} type="button" onClick={toggleReminder}>{reminderOn ? 'Reminder saved' : 'Remind me'} <ArrowRight size={16} /></button> : isEnded ? <button className={styles.primaryButton} type="button" onClick={() => navigate('/#winners')}>View winners <ArrowRight size={16} /></button> : <button className={styles.primaryButton} type="button" disabled={isParticipating} onClick={handleEntry}>{joinLabel} <ArrowRight size={16} /></button>}<small><LockKeyhole size={13} /> Secure, server-verified participation</small></div></aside></section>
      <section className={styles.detailFooterBand}><div className="container"><span><ShieldCheck size={18} /> Clear fees. Thoughtful rewards. Details you can trust.</span><Link to="/">Explore all rewards <ArrowRight size={15} /></Link></div></section>
    </main><Footer />
    {showConfirm && <Dialog title="REVIEW BEFORE YOU JOIN" labelledBy="confirm-title" onClose={() => setShowConfirm(false)}><span className={styles.modalIcon}><TicketCheck size={22} /></span><h2 id="confirm-title">Confirm your entry.</h2><p className={styles.modalDesc}>You’re about to enter the {giveaway.title} giveaway. The entry fee is deducted from your balance once confirmed.</p><div className={styles.confirmRows}><div><span>Entry fee</span><strong>{formatFee(giveaway.fee)}</strong></div><div><span>Your balance</span><strong>{formatNumber(available)} {currencyName}</strong></div><div><span>After joining</span><strong>{formatNumber(available - giveaway.fee.amount)} {currencyName}</strong></div></div><p className={styles.modalTerms}>By continuing, you confirm that you’ve reviewed this giveaway’s entry requirements and terms. One participation per account.</p>{error && <span className={styles.inlineError} role="alert">{error}</span>}<div className={styles.modalActions}><button className={styles.secondaryButton} type="button" onClick={() => setShowConfirm(false)}>Not now</button><button className={styles.primaryButton} type="button" disabled={joining} onClick={confirmJoin}>{joining ? 'Joining giveaway…' : 'Confirm & join'} {!joining && <ArrowRight size={16} />}</button></div></Dialog>}
    {claimOpen && (
      <Dialog title="YOUR REWARD, YOUR DETAILS" labelledBy="claim-title" onClose={() => setClaimOpen(false)}>
        <h2 id="claim-title">{claimSent ? 'Claim submitted.' : myStatus?.winner?.prizeType === 'GIFT_CARD' ? 'Claim your gift card.' : 'Claim your prize.'}</h2>
        {claimSent ? (
          <>
            <p className={styles.modalDesc}>Your details were submitted securely. Our team will review your claim.</p>
            <button className={styles.primaryButton} type="button" onClick={() => setClaimOpen(false)}>Done <Check size={16} /></button>
          </>
        ) : (
          <>
            <p className={styles.modalDesc}>You won {myStatus?.winner?.prize}. We only ask for details needed to deliver this reward. This form is available only to the selected winner.</p>
            <form className={styles.claimForm} onSubmit={submitClaim}>
              {myStatus?.winner?.prizeType === 'GIFT_CARD' || myStatus?.winner?.prizeType === 'DIGITAL' ? (
                <label>Email address<input name="email" autoComplete="email" type="email" required maxLength={254} /></label>
              ) : (
                <>
                  <label>Full name<input name="fullName" autoComplete="name" required maxLength={100} /></label>
                  <label>Phone number<input name="phone" autoComplete="tel" type="tel" required maxLength={20} /></label>
                  <label>Address<input name="address" autoComplete="street-address" required maxLength={250} /></label>
                  <div className={styles.claimFormRow}>
                    <label>City<input name="city" autoComplete="address-level2" required maxLength={100} /></label>
                    <label>State<input name="state" autoComplete="address-level1" required maxLength={100} /></label>
                    <label>PIN code<input name="pinCode" autoComplete="postal-code" required maxLength={10} /></label>
                  </div>
                </>
              )}
              {claimError && <span className={styles.inlineError} role="alert">{claimError}</span>}
              <button className={styles.primaryButton} type="submit" disabled={claimBusy}>{claimBusy ? 'Submitting claim…' : 'Submit claim'} {!claimBusy && <ArrowRight size={16} />}</button>
            </form>
          </>
        )}
      </Dialog>
    )}
  </>;
}

function GiveawayDetails({ user }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [giveaway, setGiveaway] = useState(null);
  const [myStatus, setMyStatus] = useState(null);
  const [loadState, setLoadState] = useState('loading');
  const [error, setError] = useState('');
  const [busyActivity, setBusyActivity] = useState('');
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimSent, setClaimSent] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderNotice, setReminderNotice] = useState('');
  const reminderKey = `veloop-giveaway-reminder:${slug}`;

  const loadGiveaway = useCallback(async () => {
    try {
      const [giveawayResult, statusResult] = await Promise.all([
        apiRequest(`/api/giveaways/slug/${encodeURIComponent(slug)}`),
        user ? apiRequest(`/api/giveaways/${encodeURIComponent(slug)}/my-status`).catch(() => null) : Promise.resolve(null),
      ]);
      setGiveaway(giveawayResult.giveaway);
      setMyStatus(statusResult);
      setLoadState('ready');
    } catch (loadError) {
      setError(loadError.message);
      throw loadError;
    }
  }, [slug, user]);

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');
    loadGiveaway().catch((loadError) => {
      if (!cancelled) {
        setError(loadError.message);
        setLoadState('error');
      }
    });
    return () => { cancelled = true; };
  }, [loadGiveaway]);

  useEffect(() => {
    setReminderOn(localStorage.getItem(reminderKey) === 'true');
    setReminderNotice('');
  }, [reminderKey]);

  const isEnded = giveaway?.status === 'ENDED';
  const isUpcoming = giveaway?.status === 'UPCOMING';
  const isParticipating = Boolean(myStatus?.participating);

  function toggleReminder() {
    try {
      if (reminderOn) localStorage.removeItem(reminderKey);
      else localStorage.setItem(reminderKey, 'true');
      setReminderOn(!reminderOn);
      setReminderNotice(reminderOn
        ? 'This browser reminder has been removed.'
        : 'Reminder saved in this browser. Push or email notifications are not configured.');
    } catch {
      setReminderNotice('This browser could not save a reminder. You can return to this page to check the start time.');
    }
  }

  async function completeActivity(activity) {
    if (!user) {
      navigate('/login');
      return;
    }
    setBusyActivity(activity.activityId);
    setError('');
    try {
      await apiRequest(`/api/giveaways/${encodeURIComponent(giveaway.id)}/activities/${encodeURIComponent(activity.activityId)}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadGiveaway();
    } catch (activityError) {
      setError(activityError.message);
    } finally {
      setBusyActivity('');
    }
  }

  async function submitClaim(event) {
    event.preventDefault();
    setClaimBusy(true);
    setClaimError('');
    const details = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await apiRequest(`/api/giveaways/${encodeURIComponent(giveaway.id)}/claim`, {
        method: 'POST',
        body: JSON.stringify(details),
      });
      setClaimSent(true);
      await loadGiveaway();
    } catch (claimSubmitError) {
      setClaimError(claimSubmitError.message);
    } finally {
      setClaimBusy(false);
    }
  }

  if (loadState === 'loading') return <><Navigation user={user} /><LoadingState /></>;
  if (loadState === 'error') return <><Navigation user={user} /><main className={`container ${styles.detailError}`}><Link className={styles.backLink} to="/"><ArrowLeft size={16} /> Giveaway home</Link><ErrorState message={error} reload={() => window.location.reload()} /></main><Footer /></>;
  if (!giveaway) return <Navigate to="/" replace />;

  const totalEntries = myStatus?.entries ?? 0;
  const activities = myStatus?.activities ?? giveaway.activities.map((activity) => ({ ...activity, completed: false }));
  const winnerCount = giveaway.prizes.reduce((total, prize) => total + prize.winnerCount, 0);

  return <>
    <Navigation user={user} />
    <main>
      <section className={styles.detailHero}>
        <div className={`container ${styles.detailHeroInner}`}>
          <div className={styles.detailCopy}>
            <Link className={styles.backLink} to="/"><ArrowLeft size={16} /> Giveaway home</Link>
            <span className={styles.eyebrow}>{giveaway.label}</span>
            <StatusPill status={giveaway.status} />
            <h1>Win a<br /><span>{giveaway.title}</span></h1>
            <p>{giveaway.description}</p>
            <div className={styles.detailCountdown}>
              <span><Clock3 size={16} /> {isEnded ? 'GIVEAWAY ENDED' : isUpcoming ? 'GIVEAWAY STARTS SOON' : 'DRAW CLOSES IN'}</span>
              {!isEnded && <Countdown endsAt={isUpcoming ? giveaway.startsAt : giveaway.endsAt} onExpire={() => loadGiveaway().catch(() => {})} />}
            </div>
            <div className={styles.detailButtonRow}>
              {isUpcoming
                ? <button className={styles.primaryButton} type="button" onClick={toggleReminder}>{reminderOn ? 'Reminder saved' : 'Remind me'} <ArrowRight size={17} /></button>
                : isEnded
                  ? <button className={styles.primaryButton} type="button" onClick={() => navigate('/#winners')}>View winners <ArrowRight size={17} /></button>
                  : <a className={styles.primaryButton} href="#activities">{isParticipating ? 'Earn more entries' : 'Earn giveaway entries'} <ArrowRight size={17} /></a>}
            </div>
            {reminderNotice && <span className={styles.balanceHint} role="status">{reminderNotice}</span>}
            {isParticipating && <span className={styles.joinedNote}><Check size={16} /> You have {formatNumber(totalEntries)} {totalEntries === 1 ? 'entry' : 'entries'} in this draw.</span>}
            {!user && !isEnded && !isUpcoming && <span className={styles.balanceHint}>Log in to complete activities and collect entries.</span>}
            {error && <span className={styles.inlineError} role="alert">{error}</span>}
          </div>
          <div className={styles.detailVisualWrap}><ProductVisual type={giveaway.visual} title={giveaway.title} large /><span className={styles.detailValue}>{giveaway.value}<small>GRAND PRIZE</small></span></div>
        </div>
      </section>

      <section className={`container ${styles.detailContent}`}>
        <div className={styles.detailMain}>
          <section id="activities" className={styles.detailCard}>
            <span className={styles.eyebrow}>YOUR ENTRIES</span>
            <h2>Complete activities. Collect entries.</h2>
            <p>Each completed activity adds entries to your account. More entries mean more chances in the draw.</p>
            <div className={styles.entrySummary}><TicketCheck size={19} /><strong>{formatNumber(totalEntries)}</strong><span>{totalEntries === 1 ? 'entry collected' : 'entries collected'}</span></div>
            <div className={styles.activityList}>
              {activities.map((activity) => (
                <article className={styles.activityCard} key={activity.activityId}>
                  <span className={styles.activityEntries}>+{activity.entries}<small>{activity.entries === 1 ? 'ENTRY' : 'ENTRIES'}</small></span>
                  <div><h3>{activity.title}</h3><p>{activity.description}</p></div>
                  {activity.completed
                    ? <span className={styles.activityComplete}><Check size={15} /> Completed</span>
                    : <button className={styles.secondaryButton} type="button" disabled={Boolean(busyActivity) || isEnded || isUpcoming} onClick={() => completeActivity(activity)}>
                      {busyActivity === activity.activityId ? 'Saving…' : user ? 'Complete activity' : 'Log in to start'}
                    </button>}
                </article>
              ))}
            </div>
          </section>

          <div className={styles.detailCard}>
            <div className={styles.detailCardHeading}><span className={styles.eyebrow}>THE IMPORTANT DETAILS</span><h2>Everything, up front.</h2></div>
            <div className={styles.detailFacts}>
              <div><span>Giveaway</span><strong>{giveaway.title}</strong></div>
              <div><span>Prize tiers</span><strong>{giveaway.prizes.length}</strong></div>
              <div><span>Total winners</span><strong>{winnerCount}</strong></div>
              <div><span>Participants</span><strong>{formatNumber(giveaway.participants)}</strong></div>
              <div><span>Draw date</span><strong>{dateLabel(giveaway.drawDate)}</strong></div>
              <div><span>Claim window</span><strong>{giveaway.claimDeadlineDays} days</strong></div>
            </div>
            <div className={styles.policyNote}><ShieldCheck size={17} /><span>Activities are recorded once per eligible period. Entries are stored by the server and used for the authorized draw; your wallet is not charged.</span></div>
          </div>

          <div className={styles.detailCard}>
            <span className={styles.eyebrow}>ABOUT THE PRIZES</span><h2>Every reward in this giveaway.</h2>
            <div className={styles.prizeAwardList}>{giveaway.prizes.map((prize) => <article className={styles.prizeAward} key={prize.prizeId}><ProductVisual type={prize.visual} title={prize.name} /><div><span className={styles.eyebrow}>PRIZE {String(prize.position).padStart(2, '0')} · {prize.winnerCount} {prize.winnerCount === 1 ? 'WINNER' : 'WINNERS'}</span><h3>{prize.name}</h3><p>{prize.description}</p><small>{prize.value} · {prize.prizeType.replace('_', ' ')}</small></div></article>)}</div>
            <div className={styles.aboutTags}><span><TicketCheck size={14} /> All entries are eligible for the listed prize tiers</span><span><Clock3 size={14} /> Claim within {giveaway.claimDeadlineDays} days</span></div>
          </div>

          <div className={styles.detailCard}>
            <span className={styles.eyebrow}>A SIMPLE, CLEAR PROCESS</span><h2>How this giveaway works.</h2>
            <ol className={styles.detailSteps}><li><span>01</span>Sign up and verify your account.</li><li><span>02</span>Complete activities to earn entries.</li><li><span>03</span>Collect daily check-in entries while the giveaway is live.</li><li><span>04</span>Winners are selected after the draw closes.</li><li><span>05</span>If selected, submit only the details needed to claim.</li></ol>
          </div>

          <div className={styles.detailCard}>
            <span className={styles.eyebrow}>THE TERMS, CLEARLY STATED</span><h2>Giveaway terms &amp; conditions.</h2>
            <div className={styles.detailFacts}><div><span>Eligibility</span><strong>{giveaway.eligibility}</strong></div><div><span>Entry requirement</span><strong>Complete eligible activities</strong></div><div><span>Giveaway duration</span><strong>{dateLabel(giveaway.startsAt)} – {dateLabel(giveaway.endsAt)}</strong></div><div><span>Winner selection</span><strong>Weighted authorized draw after giveaway ends</strong></div></div>
            <button className={styles.rulesToggle} type="button" aria-expanded={showTerms} onClick={() => setShowTerms(!showTerms)}><span><strong>Important information &amp; event rules</strong></span><ChevronDown size={18} /></button>
            {showTerms && <div className={styles.rulesContent}>{giveaway.rules.map((rule) => <p key={rule}>{rule}</p>)}</div>}
          </div>

          {myStatus?.isWinner && <div className={styles.winnerClaimCard}><span className={styles.claimIcon}><Trophy size={22} /></span><div><span className={styles.eyebrow}>A MOMENT JUST FOR YOU</span><h2>Congratulations — you won {myStatus.winner?.prize ?? 'a prize'}!</h2><p>{myStatus.winner?.prize} · claim by {myStatus.winner?.claimDeadline ? dateLabel(myStatus.winner.claimDeadline) : 'the displayed deadline'}. Your details remain private.</p>{myStatus.claimStatus === 'EXPIRED' ? <span className={styles.balanceHint}>The claim window for this prize has ended.</span> : myStatus.claimStatus ? <span className={styles.joinedNote}><Check size={15} /> {myStatus.claimStatus === 'COMPLETED' ? 'Prize delivered.' : myStatus.claimStatus === 'PROCESSING' ? 'Your claim is being processed.' : 'Claim submitted. Our team will review it.'}</span> : <button className={styles.primaryButton} type="button" onClick={() => setClaimOpen(true)}>Claim your prize <ArrowRight size={16} /></button>}</div></div>}
          {isEnded && myStatus?.participating && myStatus.winnersFinalized && !myStatus.isWinner && <div className={styles.nonWinnerCard}><span className={styles.claimIcon}><HeartHandshake size={22} /></span><div><span className={styles.eyebrow}>THANK YOU FOR TAKING PART</span><h2>The draw is complete.</h2><p>Your {formatNumber(totalEntries)} entries were not selected this time. Explore the next reward.</p><Link className={styles.secondaryButton} to="/#winners">View winners <ArrowRight size={15} /></Link></div></div>}
        </div>

        <aside className={styles.detailAside}><div className={styles.stickyJoin}>
          <span className={styles.eyebrow}>YOUR GIVEAWAY ENTRIES</span><h3>{isParticipating ? `${formatNumber(totalEntries)} ${totalEntries === 1 ? 'entry' : 'entries'} collected` : 'Ready to take part?'}</h3><p>Complete eligible activities while the giveaway is live. Each entry gives you another chance in the draw.</p>
          <div className={styles.asideFee}><span>PRIZE TIERS</span><strong>{giveaway.prizes.length}</strong></div><div className={styles.asideFee}><span>TOTAL WINNERS</span><strong>{winnerCount}</strong></div>
          {isUpcoming ? <button className={styles.primaryButton} type="button" onClick={toggleReminder}>{reminderOn ? 'Reminder saved' : 'Remind me'} <ArrowRight size={16} /></button> : isEnded ? <button className={styles.primaryButton} type="button" onClick={() => navigate('/#winners')}>View winners <ArrowRight size={16} /></button> : <a className={styles.primaryButton} href="#activities">{isParticipating ? 'Earn more entries' : user ? 'Complete activities' : 'Log in to participate'} <ArrowRight size={16} /></a>}
          <small><LockKeyhole size={13} /> Server-verified activity entries</small>
        </div></aside>
      </section>
      <section className={styles.detailFooterBand}><div className="container"><span><ShieldCheck size={18} /> Clear rules. Earned entries. Thoughtful rewards.</span><Link to="/">Explore the giveaway <ArrowRight size={15} /></Link></div></section>
    </main>
    <Footer />
    {claimOpen && <Dialog title="YOUR REWARD, YOUR DETAILS" labelledBy="claim-title" onClose={() => setClaimOpen(false)}>
      <h2 id="claim-title">{claimSent ? 'Claim submitted.' : myStatus?.winner?.prizeType === 'GIFT_CARD' ? 'Claim your gift card.' : 'Claim your prize.'}</h2>
      {claimSent ? <><p className={styles.modalDesc}>Your details were submitted securely. Our team will review your claim.</p><button className={styles.primaryButton} type="button" onClick={() => setClaimOpen(false)}>Done <Check size={16} /></button></> : <>
        <p className={styles.modalDesc}>You won {myStatus?.winner?.prize}. We only ask for details needed to deliver this reward. This form is available only to the selected winner.</p>
        <form className={styles.claimForm} onSubmit={submitClaim}>
          {myStatus?.winner?.prizeType === 'GIFT_CARD' || myStatus?.winner?.prizeType === 'DIGITAL'
            ? <label>Email address<input name="email" autoComplete="email" type="email" required maxLength={254} /></label>
            : <><label>Full name<input name="fullName" autoComplete="name" required maxLength={100} /></label><label>Phone number<input name="phone" autoComplete="tel" type="tel" required maxLength={20} /></label><label>Address<input name="address" autoComplete="street-address" required maxLength={250} /></label><div className={styles.claimFormRow}><label>City<input name="city" autoComplete="address-level2" required maxLength={100} /></label><label>State<input name="state" autoComplete="address-level1" required maxLength={100} /></label><label>PIN code<input name="pinCode" autoComplete="postal-code" required maxLength={10} /></label></div></>}
          {claimError && <span className={styles.inlineError} role="alert">{claimError}</span>}
          <button className={styles.primaryButton} type="submit" disabled={claimBusy}>{claimBusy ? 'Submitting claim…' : 'Submit claim'} {!claimBusy && <ArrowRight size={16} />}</button>
        </form>
      </>}
    </Dialog>}
  </>;
}

function AuthPage({ mode, setUser }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    try {
      const result = await apiRequest(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(fields) });
      if (result.requiresEmailVerification) {
        setNotice(result.message);
        form.reset();
        return;
      }
      storeAccessToken(result.token);
      setUser(result.user);
      navigate('/');
    } catch (requestError) { setError(requestError.message); } finally { setBusy(false); }
  }
  return <><Navigation /><main className={styles.authPage}><Link className={styles.backLink} to="/"><ArrowLeft size={16} /> Giveaway home</Link><section className={styles.authCard}><span className={styles.authIcon}><Gift size={22} /></span><span className={styles.eyebrow}>YOUR VELOOP REWARDS ACCOUNT</span><h1>{mode === 'login' ? 'Welcome back.' : 'A little more joy.'}</h1><p>{mode === 'login' ? 'Log in to review your balance and take part.' : 'Create an account to explore your rewards.'}</p><form className={styles.claimForm} onSubmit={submit}>{mode === 'signup' && <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>}<label>Email address<input name="email" autoComplete="email" type="email" required maxLength={254} /></label><label>Password<input name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} type="password" minLength={8} required /></label>{error && <span className={styles.inlineError} role="alert">{error}</span>}{notice && <span className={styles.joinedNote} role="status">{notice}</span>}<button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={16} /></button></form>{mode === 'login' && <p className={styles.authSwitch}><Link to="/forgot-password">Forgot your password?</Link> · <Link to="/resend-verification">Resend verification email</Link></p>}<p className={styles.authSwitch}>{mode === 'login' ? 'New to VELOOP?' : 'Already have an account?'} <Link to={mode === 'login' ? '/signup' : '/login'}>{mode === 'login' ? 'Create an account' : 'Log in'}</Link></p><span className={styles.demoNote}>Keep your password secure and never share it.</span></section></main><Footer /></>;
}

function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState('ready');
  const [message, setMessage] = useState('');
  const token = searchParams.get('token');

  async function verify() {
    if (!token) {
      setState('error');
      setMessage('This verification link is missing its token.');
      return;
    }
    setState('verifying');
    try {
      const result = await apiRequest('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
      setState('success');
      setMessage(result.message);
    } catch (error) {
      setState('error');
      setMessage(error.message);
    }
  }

  return <><Navigation /><main className={styles.authPage}><section className={styles.authCard}><span className={styles.eyebrow}>ACCOUNT SECURITY</span><h1>{state === 'verifying' ? 'Verifying your email…' : state === 'success' ? 'You’re verified.' : 'Verify your email address.'}</h1><p role={state === 'error' ? 'alert' : 'status'}>{message || 'Confirm your email address to activate your account.'}</p>{state === 'ready' && <button className={styles.primaryButton} type="button" onClick={verify} disabled={!token}>Verify email <ArrowRight size={16} /></button>}{state !== 'ready' && state !== 'verifying' && <Link className={styles.primaryButton} to={state === 'success' ? '/login' : '/resend-verification'}>{state === 'success' ? 'Continue to login' : 'Request a new link'} <ArrowRight size={16} /></Link>}</section></main><Footer /></>;
}

function AccountEmailForm({ mode }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isResend = mode === 'resend-verification';
  const title = isResend ? 'Verify your email.' : 'Reset your password.';
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const result = await apiRequest(`/api/auth/${isResend ? 'resend-verification' : 'forgot-password'}`, {
        method: 'POST',
        body: JSON.stringify(fields),
        signal: controller.signal,
      });
      setMessage(result.message);
      form.reset();
    } catch (requestError) {
      setError(requestError.name === 'AbortError'
        ? 'The email service took too long to respond. Please try again shortly.'
        : requestError.message);
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }
  return <><Navigation /><main className={styles.authPage}><Link className={styles.backLink} to="/login"><ArrowLeft size={16} /> Back to login</Link><section className={styles.authCard}><span className={styles.eyebrow}>ACCOUNT SECURITY</span><h1>{title}</h1><p>Enter your account email. If an action is needed, we’ll send a secure link.</p><form className={styles.claimForm} onSubmit={submit}><label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>{error && <span className={styles.inlineError} role="alert">{error}</span>}{message && <span className={styles.joinedNote} role="status">{message}</span>}<button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send secure link'} <ArrowRight size={16} /></button></form></section></main><Footer /></>;
}

function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const token = searchParams.get('token');
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    if (fields.password !== fields.confirmPassword) {
      setError('The passwords do not match.');
      setBusy(false);
      return;
    }
    try {
      const result = await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password: fields.password }),
      });
      setMessage(result.message);
      form.reset();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }
  return <><Navigation /><main className={styles.authPage}><section className={styles.authCard}><span className={styles.eyebrow}>ACCOUNT SECURITY</span><h1>Choose a new password.</h1>{token ? <form className={styles.claimForm} onSubmit={submit}><label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label><label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>{error && <span className={styles.inlineError} role="alert">{error}</span>}{message && <span className={styles.joinedNote} role="status">{message}</span>}{message ? <Link className={styles.primaryButton} to="/login">Continue to login <ArrowRight size={16} /></Link> : <button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'} <ArrowRight size={16} /></button>}</form> : <p role="alert">This reset link is missing its token. Request a new one from the login page.</p>}</section></main><Footer /></>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setAuthReady(true);
      return;
    }
    apiRequest('/api/auth/me')
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch((error) => {
        if (error.status === 401) clearAccessToken();
      })
      .finally(() => setAuthReady(true));
  }, []);
  function logout() {
    clearAccessToken();
    setUser(null);
  }
  const home = useMemo(() => <HomePage user={user} onLogout={logout} />, [user]);
  return <Routes><Route path="/" element={home} /><Route path="/giveaway/:slug" element={<GiveawayDetails user={user} onUserChange={setUser} />} /><Route path="/wallet" element={authReady ? <WalletPage user={user} onLogout={logout} /> : <LoadingState />} /><Route path="/admin" element={authReady ? <AdminDashboard user={user} onLogout={logout} /> : <LoadingState />} /><Route path="/login" element={<AuthPage mode="login" setUser={setUser} />} /><Route path="/signup" element={<AuthPage mode="signup" setUser={setUser} />} /><Route path="/verify-email" element={<VerifyEmailPage />} /><Route path="/resend-verification" element={<AccountEmailForm mode="resend-verification" />} /><Route path="/forgot-password" element={<AccountEmailForm mode="forgot-password" />} /><Route path="/reset-password" element={<ResetPasswordPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>;
}

/**
 * The new coach console (/coach): a sidebar like the coach admin prototype, grouped by job (decision 0025).
 * It lives next to the old console, which stays at /today, /program… until Vadim retires it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useGetCoachInbox, getGetCoachInboxQueryKey } from '@workspace/api-client-react';
import { useMe, isCoaching } from '@/lib/session';
import './coach.css';

type Item = [href: string, label: string, opts?: { old?: boolean; coachOnly?: boolean }];
/** "old" = still the old page inside the new layout; its redesign comes in a later step. */
const NAV: [string | null, Item[]][] = [
  [null, [['/', 'Needs you']]],
  ['Coaching', [['/members', 'Members'], ['/pods', 'Pods'], ['/challenges', 'Challenges'], ['/messages', 'Messages'], ['/food', 'Food'], ['/log', 'Log results']]],
  ['Programming', [['/program', 'Program'], ['/calendar', 'Calendar'], ['/workouts', 'Workouts'], ['/movements', 'Movements'], ['/knowledge', 'Chalkboard', { old: true, coachOnly: true }]]],
  ['Data', [['/fitness', 'Fitness'], ['/benchmarks', 'Benchmarks'], ['/app-use', 'App use', { coachOnly: true }]]],
  ['Grow', [['/people', 'People', { coachOnly: true }], ['/follow-up', 'Follow up', { coachOnly: true }], ['/emails', 'Emails', { coachOnly: true }], ['/results', 'Results', { coachOnly: true }]]],
  ['Business', [['/settings', 'Settings'], ['/account', 'Account', { old: true }]]],
];
const TITLES: Record<string, string> = { '/': 'Needs you', '/members': 'Members', '/pods': 'Pods', '/challenges': 'Challenges', '/messages': 'Messages', '/food': 'Food', '/app-use': 'App use', '/emails': 'Emails', '/people': 'People', '/follow-up': 'Follow up', '/results': 'Results', '/log': 'Log results', '/today': 'Today', '/program': 'Program', '/calendar': 'Calendar',
  '/workouts': 'Workouts', '/movements': 'Movements', '/knowledge': 'Chalkboard', '/fitness': 'Fitness', '/analysis': 'Program mix', '/benchmarks': 'Benchmarks', '/settings': 'Settings', '/account': 'Account', '/history': 'History', '/athletes': 'Athletes' };

type Night = 'auto' | 'day' | 'night';
const NIGHT_KEY = 'cx.night';
/** Same as the phone app: night colors in the evening (7 PM to 6 AM) unless set to always or off. */
function useNight(): [boolean, Night, () => void] {
  const [mode, setMode] = useState<Night>(() => (localStorage.getItem(NIGHT_KEY) as Night | null) ?? 'auto');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const h = new Date().getHours();
  const dark = mode === 'night' || (mode === 'auto' && (h >= 19 || h < 6));
  const next = () => { const n: Night = mode === 'auto' ? 'night' : mode === 'night' ? 'day' : 'auto'; localStorage.setItem(NIGHT_KEY, n); setMode(n); };
  return [dark, mode, next];
}

export function CoachShell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const me = useMe();
  const [dark, mode, nextMode] = useNight();
  const inbox = useGetCoachInbox({ query: { queryKey: getGetCoachInboxQueryKey(), enabled: isCoaching(me), staleTime: 30000 } });
  const waiting = (inbox.data as { waiting?: number } | undefined)?.waiting ?? 0;
  const key = '/' + (path.split('/')[1] ?? '');
  useEffect(() => { document.title = `${TITLES[key] ?? 'Coach'} · Noskov Fitness coach`; }, [key]);
  // On a phone the menu folds into a top bar; choosing a screen or Escape closes it.
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); menuButton.current?.focus(); } };
    document.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [menu]);
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return (
    <div className={`cx ${dark ? 'cx-night' : 'cx-day'}`}>
      <header className="mbar">
        <button ref={menuButton} type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="cx-menu" aria-label={menu ? 'Close menu' : 'Menu'}><span aria-hidden="true">{menu ? '✕' : '☰'}</span></button>
        <Link href="/" className="brand">Noskov Fitness</Link>
        {waiting ? <Link href="/messages" className="n" aria-label={`Messages: ${waiting} waiting`}>{waiting}</Link> : null}
      </header>
      <nav className={menu ? 'side open' : 'side'} id="cx-menu" aria-label="Coach console" onClick={(e) => { if ((e.target as Element).closest('a')) setMenu(false); }}>
        <Link href="/" className="brand">Noskov Fitness</Link>
        <div className="who">Coach · {me?.user.name ?? ''}</div>
        {NAV.filter(([, items]) => me?.user.isCoach || items.some(([, , o]) => !o?.coachOnly)).map(([h, items]) => (
          <div key={h ?? 'top'}>
            {h ? <h4>{h}</h4> : null}
            {items.filter(([, , o]) => !o?.coachOnly || me?.user.isCoach).map(([href, label, o]) => (
              <Link key={href} href={href} aria-current={key === href ? 'page' : undefined}>
                <span>{label}</span>
                {href === '/messages' && waiting ? <span className="n" aria-label={`${waiting} waiting`}>{waiting}</span> : o?.old ? <span className="old">old page</span> : null}
              </Link>
            ))}
          </div>
        ))}
        <div className="foot">
          <a href={`${base}/today`}>Open the old console</a>
          <a href="#" onClick={(e) => { e.preventDefault(); nextMode(); }}>Night colors: {mode === 'auto' ? 'evening' : mode === 'night' ? 'always' : 'off'}</a>
          <p>"old page" = the old console's page, shown here until its redesign is built.</p>
        </div>
      </nav>
      <main className={key === '/program' || key === '/calendar' || key === '/benchmarks' ? 'wide' : undefined}>{children}</main>
    </div>
  );
}

/** An old console page inside the new layout, marked as such. */
export function Legacy({ children }: { children: ReactNode }) {
  return <div className="legacy">{children}</div>;
}

/** A side panel over the page (person, day…); Escape or a click outside closes it. */
export function Drawer({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  return (
    <div className="cx-drawer" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className={wide ? 'x wide' : 'x'}>
        <div className="row sp dh"><h1 style={{ fontSize: 28 }}>{title}</h1><button className="b g sm" type="button" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  );
}

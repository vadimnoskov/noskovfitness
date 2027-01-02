import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, Redirect, Route, Switch, useLocation, useSearch, Router as WouterRouter } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import NotFound from '@/pages/not-found';
import CalendarPage from '@/pages/calendar';
import Analysis from '@/pages/analysis';
import Benchmarks from '@/pages/benchmarks';
import Settings from '@/pages/settings';
import { KnowledgeMap, KnowledgeCardPage, KnowledgeAsk } from '@/pages/knowledge';
import { MovementsPage, MovementPage } from '@/pages/movements';
import { CoachPage } from '@/pages/coach';
import Login from '@/pages/login';
import Today from '@/pages/today';
import History from '@/pages/history';
import WorkoutPage from '@/pages/workout';
import WorkoutsPage from '@/pages/workouts';
import Account from '@/pages/account';
import FitnessPage from '@/pages/fitness';
import { SessionProvider, useMe, isCoaching } from '@/lib/session';
import { useProgram } from '@/lib/program';
import AthletesPage from '@/pages/athletes';
import MessagesPage from '@/pages/messages';
import { CoachShell, Legacy } from '@/coach/Shell';
import NeedsYou from '@/coach/NeedsYou';
import Members from '@/coach/Members';
import CoachProgram from '@/coach/Program';
import CoachPods from '@/coach/Pods';
import CoachCalendar from '@/coach/Calendar';
import CoachLog from '@/coach/LogResults';
import CoachWorkouts from '@/coach/Workouts';
import CoachMovements from '@/coach/Movements';
import CoachFitness from '@/coach/Fitness';
import CoachBenchmarks from '@/coach/Benchmarks';
import CoachSettings from '@/coach/Settings';
import CoachChallenges from '@/coach/Challenges';
import CoachAppUse from '@/coach/AppUse';
import CoachFollowUp from '@/coach/FollowUp';
import CoachGrowth from '@/coach/Results';
import CoachKnown from '@/coach/People';
import CoachEmails from '@/coach/Emails';
import CoachFood from '@/coach/Food';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

const TITLES: Record<string, string> = {
  '/today': 'Today', '/history': 'History', '/workouts': 'Workouts', '/account': 'Account', '/calendar': 'Program calendar',
  '/analysis': 'Programming analysis', '/athletes': 'Athletes', '/benchmarks': 'Benchmarks', '/settings': 'Programming settings', '/messages': 'Messages', '/login': 'Sign in',
};

function Layout({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const me = useMe();
  const [menu, setMenu] = useState(false);
  useEffect(() => { document.title = TITLES[path] ? `${TITLES[path]} · Noskov Fitness` : 'Noskov Fitness'; setMenu(false); }, [path]);
  if (path === '/login') return <main>{children}</main>;
  const coach = !!me?.user.isCoach;
  const coaching = isCoaching(me);
  return (
    <>
      <header className="top">
        <Link href="/today" className="brand">Noskov Fitness</Link>
        {/* On phones the menu folds into a button at the top right. */}
        <button type="button" className="menubtn" aria-expanded={menu} aria-controls="mainnav" aria-label="Menu" onClick={() => setMenu(!menu)}>
          <span aria-hidden="true">{menu ? '✕' : '☰'}</span>
        </button>
        <nav aria-label="Main" id="mainnav" className={menu ? 'open' : undefined}>
          <Link href="/today">Today</Link>
          <Link href="/history">History</Link>
          <Link href="/workouts">Workouts</Link>
          <Link href="/benchmarks">Benchmarks</Link>
          <Link href="/fitness">Fitness</Link>
          {coaching ? (
            <>
              <Link href="/messages">Messages</Link>
              <Link href="/athletes">Athletes</Link>
              <Link href="/coach/program">Program</Link>
              <Link href="/calendar">Calendar</Link>
              <Link href="/analysis">Analysis</Link>
            </>
          ) : null}
          {coach ? <Link href="/knowledge">Chalkboard</Link> : null}
          {coaching ? <Link href="/settings">Settings</Link> : null}
          <Link href="/account">Account</Link>
          {coaching ? <Link href="/coach" className="newcx">New console</Link> : null}
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}

/** The console's own address, coach.noskovfitness.com (decision 0067): the same site, opening on the console. */
const CONSOLE_SITE = window.location.hostname.startsWith('coach.');

/** Planning screens are for the coach only (for now). */
function CoachOnly({ children, any }: { children: ReactNode; any?: boolean }) {
  const me = useMe();
  if (!me) return <p className="empty">Loading…</p>;
  if (!(any ? isCoaching(me) : me.user.isCoach)) return <Redirect to="/today" replace />;
  return <>{children}</>;
}

/** The old planner's address (bookmarks, links on old pages) opens the same program in the console. */
function ToConsoleProgram() {
  const q = new URLSearchParams(useSearch()), program = useProgram();
  if (!q.has('program') && program !== 'family') q.set('program', program);
  return <Redirect to={`/coach/program?${q}`} replace />;
}

/** Food was two pages before; ?a= is someone's journal. */
function ToFood() {
  const q = useSearch();
  return <Redirect to={`/food${q ? `?${q}` : ''}`} replace />;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/"><Redirect to={CONSOLE_SITE ? '/coach' : '/today'} replace /></Route>
        <Route path="/today" component={Today} />
        <Route path="/history" component={History} />
        <Route path="/workout/:id" component={WorkoutPage} />
        <Route path="/workouts" component={WorkoutsPage} />
        <Route path="/account" component={Account} />
        <Route path="/benchmarks" component={Benchmarks} />
        <Route path="/fitness" component={FitnessPage} />
        <Route path="/messages"><CoachOnly any><MessagesPage /></CoachOnly></Route>
        <Route path="/athletes"><CoachOnly any><AthletesPage /></CoachOnly></Route>
        <Route path="/calendar"><CoachOnly any><CalendarPage /></CoachOnly></Route>
        <Route path="/program"><CoachOnly any><ToConsoleProgram /></CoachOnly></Route>
        <Route path="/analysis"><CoachOnly any><Analysis /></CoachOnly></Route>
        <Route path="/knowledge/movements/:key"><CoachOnly><MovementPage /></CoachOnly></Route>
        <Route path="/knowledge/movements"><CoachOnly><MovementsPage /></CoachOnly></Route>
        <Route path="/knowledge/coach"><CoachOnly><CoachPage /></CoachOnly></Route>
        <Route path="/knowledge/ask"><CoachOnly><KnowledgeAsk /></CoachOnly></Route>
        <Route path="/knowledge/:id"><CoachOnly><KnowledgeCardPage /></CoachOnly></Route>
        <Route path="/knowledge"><CoachOnly><KnowledgeMap /></CoachOnly></Route>
        <Route path="/settings"><CoachOnly any><Settings /></CoachOnly></Route>
        <Route path="/login" component={Login} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

/**
 * The new coach console at /coach (decision 0025). Redesigned screens are its own; the rest are the old pages inside the
 * new layout until their redesign lands. Links inside them stay in /coach.
 */
function CoachRouter() {
  const me = useMe();
  if (!me) return <p className="empty">Loading…</p>;
  if (!isCoaching(me)) return <Redirect to="~/today" replace />;
  const old = (el: ReactNode) => <Legacy>{el}</Legacy>;
  return (
    <CoachShell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/"><NeedsYou /></Route>
          <Route path="/members"><Members /></Route>
          <Route path="/pods"><CoachPods /></Route>
          <Route path="/messages">{old(<MessagesPage />)}</Route>
          <Route path="/today">{old(<Today />)}</Route>
          <Route path="/history">{old(<History />)}</Route>
          <Route path="/workout/:id">{old(<WorkoutPage />)}</Route>
          <Route path="/workouts"><CoachWorkouts /></Route>
          <Route path="/movements"><CoachMovements /></Route>
          <Route path="/challenges"><CoachChallenges /></Route>
          <Route path="/app-use"><CoachOnly><CoachAppUse /></CoachOnly></Route>
          <Route path="/people"><CoachOnly><CoachKnown /></CoachOnly></Route>
          <Route path="/follow-up"><CoachOnly><CoachFollowUp /></CoachOnly></Route>
          <Route path="/results"><CoachOnly><CoachGrowth /></CoachOnly></Route>
          <Route path="/emails"><CoachOnly><CoachEmails /></CoachOnly></Route>
          <Route path="/food"><CoachFood /></Route>
          {/* Addresses from before decision 0063, also in emails already sent. */}
          <Route path="/journals"><ToFood /></Route>
          <Route path="/food-members"><ToFood /></Route>
          <Route path="/food-test"><ToFood /></Route>
          <Route path="/account">{old(<Account />)}</Route>
          <Route path="/benchmarks/full">{old(<Benchmarks />)}</Route>
          <Route path="/benchmarks"><CoachBenchmarks /></Route>
          <Route path="/fitness"><CoachFitness /></Route>
          <Route path="/athletes">{old(<AthletesPage />)}</Route>
          <Route path="/calendar/full">{old(<CalendarPage />)}</Route>
          <Route path="/calendar"><CoachCalendar /></Route>
          <Route path="/log"><CoachOnly any><CoachLog /></CoachOnly></Route>
          <Route path="/program/full"><Redirect to="/program" replace /></Route>
          <Route path="/program"><CoachProgram /></Route>
          <Route path="/analysis"><CoachFitness tab="mix" /></Route>
          <Route path="/knowledge/movements/:key"><CoachOnly>{old(<MovementPage />)}</CoachOnly></Route>
          <Route path="/knowledge/movements"><CoachOnly>{old(<MovementsPage />)}</CoachOnly></Route>
          <Route path="/knowledge/coach"><CoachOnly>{old(<CoachPage />)}</CoachOnly></Route>
          <Route path="/knowledge/ask"><CoachOnly>{old(<KnowledgeAsk />)}</CoachOnly></Route>
          <Route path="/knowledge/:id"><CoachOnly>{old(<KnowledgeCardPage />)}</CoachOnly></Route>
          <Route path="/knowledge"><CoachOnly>{old(<KnowledgeMap />)}</CoachOnly></Route>
          <Route path="/settings/full">{old(<Settings />)}</Route>
          <Route path="/settings"><CoachSettings /></Route>
          <Route>{old(<NotFound />)}</Route>
        </Switch>
      </RoutedErrorBoundary>
    </CoachShell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <SessionProvider>
          <Switch>
            <Route path="/coach" nest><CoachRouter /></Route>
            <Route><Layout><Router /></Layout></Route>
          </Switch>
        </SessionProvider>
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;

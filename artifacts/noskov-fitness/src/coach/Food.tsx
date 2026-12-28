/**
 * Food (decision 0063): one page for everyone who has it. Who needs someone and messages to check at the top, then
 * People, Suggestions (what "Your week" looks for) and Settings (who reads, whole challenges, AI money). Who has which
 * version is chosen per person in Members. With ?a= it is one person's journal.
 */
import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachFoodTestQueryKey, useCoachJournalAction, useGetCoachFoodTest, useSetCoachFoodChallenge, useSetCoachFoodIdea, useSetCoachFoodPattern, useSetCoachFoodTest, useSetCoachFoodTester, useSetCompanionModel, type CoachCompanion, type CoachFoodTest, type CoachFoodTestLimitsInput, type CoachJournal, type FoodSpending } from '@workspace/api-client-react';
import { niceDate, shortDay, since } from './format';
import { FOOD, STATE, Switch, errText, firstNames, useCompanion, useRefreshJournal } from './CompanionCard';
import { CoachingUse, usd } from './FoodUse';
import { ClientJournal } from './JournalClient';

const GRAPH = { gathering: 'Growing', pattern: 'Line started', early: 'Taking shape', ready: 'Clear', fading: 'Fading', resting: 'Resting' } as const;
const GOAL = { lose: 'Lose body fat', stay: 'Stay', gain: 'Gain slowly' } as const;
type Tester = CoachFoodTest['testers'][number];

/** The page comes back from every change, so it is put in place without loading again. */
function usePage() {
  const qc = useQueryClient(), refresh = useRefreshJournal();
  const q = useGetCoachFoodTest({ query: { queryKey: getGetCoachFoodTestQueryKey(), refetchInterval: 60000, retry: false } });
  const done = { onSuccess: (d: unknown) => { if (d && typeof d === 'object' && 'testers' in d) qc.setQueryData(getGetCoachFoodTestQueryKey(), d); else void qc.invalidateQueries({ queryKey: getGetCoachFoodTestQueryKey() }); refresh(); } };
  return { q, d: q.data as CoachFoodTest | undefined, done };
}

const quietDays = (t: Tester) => (t.state === 'on' && t.days > 3 ? Math.floor((Date.now() - (t.lastEntry ? Date.parse(t.lastEntry) : 0)) / 86400000) : 0);
function status(t: Tester): [string, string] {
  if (t.state === 'waiting') return ['Talk with them first', 'p-or'];
  if (t.alerts.length || t.hold) return t.state === 'closed' ? ['Health answer: not in this version', ''] : [t.hold ? 'Paused, please contact' : 'Please contact', 'p-or'];
  const q = quietDays(t);
  if (t.state === 'on') return q >= 3 ? [t.lastEntry ? `Quiet for ${q} days` : 'Nothing written yet', ''] : ['On', 'p-te'];
  return [t.state === 'start' ? (t.days ? 'Started, needs their OK again' : 'Waiting for their start') : STATE[t.state], ''];
}

export default function Food() {
  const a = new URLSearchParams(useSearch()).get('a');
  return a ? <ClientJournal key={a} athleteId={a} /> : <Page />;
}

const TABS = [['people', 'People'], ['suggestions', 'Suggestions'], ['settings', 'Settings']] as const;
type Done = ReturnType<typeof usePage>['done'];
/** `t` is missing for a coach who only has 1:1 clients: Food Assistant is for the people who run it. */
function Page() {
  const [days, setDays] = useState(30);
  const { q, d: t, done } = usePage(), { d, isError } = useCompanion(days);
  const asked = new URLSearchParams(useSearch()).get('tab'), [, navigate] = useLocation();
  const tab = (t && TABS.find(([k]) => k === asked)?.[0]) || 'people';
  return (
    <div className="x" style={{ display: 'contents' }}>
      <h1>Food</h1>
      {!d || (!t && !q.isError) ? <p className="sub">{isError ? "Couldn't load. Try again in a moment." : 'Loading…'}</p> : (
        <>
          <Attention d={d} t={t} done={done} />
          {t ? <div className="tabs" role="group" aria-label="Show">{TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => navigate(k === 'people' ? '/food' : `/food?tab=${k}`, { replace: true })}>{l}</button>)}</div> : null}
          {tab === 'people' ? <People d={d} t={t} onDays={setDays} /> : tab === 'suggestions' ? <><Patterns d={t!} done={done} /><Answers d={t!} /></> : <Settings key={JSON.stringify([t!.limits, d.ai.monthLimitUsd])} d={d} t={t!} done={done} />}
        </>
      )}
    </div>
  );
}

/** A limit in one click, from the forecast. */
function useRaise(done: Done) {
  const assistant = useSetCoachFoodTest(), coaching = useSetCompanionModel(), refresh = useRefreshJournal();
  return { busy: assistant.isPending || coaching.isPending, error: assistant.error ?? coaching.error,
    raise: (which: 'assistant' | 'coaching', monthLimitUsd: number) => (which === 'assistant' ? assistant.mutate({ data: { monthLimitUsd } }, done) : coaching.mutate({ data: { monthLimitUsd } }, { onSuccess: refresh })) };
}
const forecast = (s: FoodSpending) => (s.level === 'reached' ? 'The limit is reached: entries are saved, but the assistant does not answer until next month or a higher limit.'
  : s.reachedOn ? `At this pace, about ${usd(s.perDayUsd)} a day, the limit is reached around ${niceDate(s.reachedOn)}.` : s.perDayUsd ? `At this pace, about ${usd(s.perDayUsd)} a day, it will be about ${usd(s.monthEndUsd)} by the end of the month.` : 'Nothing spent in the last seven days.');

/** What needs a person, before everything else. */
function Attention({ d, t, done }: { d: CoachCompanion; t?: CoachFoodTest; done: Done }) {
  const talk = useCoachJournalAction(), r = useRaise(done), need = t?.testers.filter((x) => x.canRead && (x.alerts.length || x.state === 'waiting')) ?? [];
  const money = [...(t ? [['assistant', t.spending] as const] : []), ...(d.canSetUp ? [['coaching', d.ai.spending] as const] : [])].filter(([, s]) => s.level === 'reached' || (s.level !== 'ok' && s.suggestedUsd));
  const heavy = t ? t.testers.filter((x) => t.limits.personLimitUsd > 0 && x.monthCostUsd >= t.limits.personLimitUsd * 0.8) : [];
  return (
    <>
      {!d.ai.aiOn ? <div className="warnbox">Claude is not connected on this server (ANTHROPIC_API_KEY). Entries are saved, but nothing reads them.</div> : null}
      {t && !t.limits.coachId ? <div className="warnbox">Before you can turn on Food Assistant, choose who talks with people: <Link href="/food?tab=settings">Settings</Link>.</div> : null}
      {d.clients.filter((c) => c.alerts).map((c) => (
        <div className="warnbox row sp" key={c.id} role="alert"><b>{c.name} needs you: {c.alerts} open alert{c.alerts === 1 ? '' : 's'}</b><Link className="b sm" href={`/food?a=${c.id}`}>Open</Link></div>
      ))}
      {need.map((x) => (
        <div className="warnbox row sp" role="alert" key={x.id}>
          <span><b>{x.alerts.some((a) => a.level === 'urgent') ? `Urgent: contact ${x.name} now.` : `Please contact ${x.name}.`}</b> {x.alerts.map((a) => a.label).join('; ')}{x.alerts[0] ? `, ${since(x.alerts[0].createdAt)}` : ''}. {x.hold ? `The assistant is paused for ${x.name.split(' ')[0]}. "We talked" starts it again.` : '"We talked" closes this.'}</span>
          <span className="row"><Link className="b g sm" href={`/food?a=${x.id}`}>Open</Link><button className="b sm" type="button" disabled={talk.isPending} onClick={() => talk.mutate({ data: { athleteId: x.id, action: 'talked' } }, done)}>We talked</button></span>
        </div>
      ))}
      {[...new Set(t?.flags.map((f) => f.athleteId))].map((id) => { const items = t!.flags.filter((f) => f.athleteId === id), f = items[0]!; return <Misuse key={id} athleteId={id} name={f.name.split(' ')[0]!} full={f.name} items={items} warnings={f.warnings} draft={f.draft} />; })}
      {money.map(([which, s]) => (
        <div className="warnbox row sp" role="alert" key={which}><span><b>{FOOD[which]}: {usd(s.spentUsd)} of ${s.limitUsd} for AI used this month.</b> {forecast(s)}</span>
          {d.canSetUp && s.suggestedUsd ? <button className="b sm" type="button" disabled={r.busy} onClick={() => r.raise(which, s.suggestedUsd!)}>Raise it to ${s.suggestedUsd}</button> : null}</div>
      ))}
      {heavy.map((x) => <div className="warnbox row sp" role="alert" key={x.id}><span><b>{x.name} has used {usd(x.monthCostUsd)} of the ${t!.limits.personLimitUsd} for one person this month.</b> {x.monthCostUsd >= t!.limits.personLimitUsd ? `The assistant has stopped answering ${x.name.split(' ')[0]} until next month or a higher limit.` : `At the limit the assistant stops answering ${x.name.split(' ')[0]} until next month.`}</span><Link className="b g sm" href="/food?tab=settings">Raise it in Settings</Link></div>)}
      {talk.isError || r.error ? <div className="warnbox" role="alert">{errText(talk.error ?? r.error, 'That did not work. Try again.')}</div> : null}
    </>
  );
}

const FILTERS = [['all', 'Everyone with Food'], ['assistant', FOOD.assistant], ['coaching', FOOD.coaching]] as const;
function People({ d, t, onDays }: { d: CoachCompanion; t?: CoachFoodTest; onDays: (n: number) => void }) {
  const [show, setShow] = useState<(typeof FILTERS)[number][0]>('all'), [, navigate] = useLocation();
  const rows = d.people.filter((p) => p.food !== 'off'), list = rows.filter((p) => show === 'all' || p.food === show), more = show === 'assistant';
  const order = { waiting: 0, on: 1, paused: 2, start: 3, closed: 4, ended: 5, off: 6 };
  return (
    <>
      <div className="kpi">
        <div><b>{rows.filter((p) => p.state === 'on').length}</b><span className="sub">using it now</span></div>
        <div><b>{rows.filter((p) => p.state === 'start').length}</b><span className="sub">have it, not started yet</span></div>
        {t ? <div><b>{usd(t.spending.spentUsd)}</b><span className="sub">of ${t.spending.limitUsd} for AI this month, Food Assistant{t.spending.perDayUsd ? `. About ${usd(t.spending.monthEndUsd)} by the end of the month` : ''}</span></div> : null}
        <div><b>{usd(d.ai.spending.spentUsd)}</b><span className="sub">of ${d.ai.spending.limitUsd} for AI this month, 1:1 coaching{d.ai.spending.perDayUsd ? `. About ${usd(d.ai.spending.monthEndUsd)} by the end of the month` : ''}</span></div>
      </div>
      <div className="row sp">
        <div className="tabs" role="group" aria-label="Which version">{FILTERS.map(([k, l]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div>
        <select className="in" style={{ width: 'auto' }} aria-label="Turn Food on for someone" value="" onChange={(e) => navigate(`/members?m=${e.target.value}&food=${show === 'coaching' ? 'coaching' : 'assistant'}`)}><option value="">+ Turn on for someone</option>{d.people.filter((p) => p.food === 'off' && (show === 'coaching' || p.under18 !== 'known')).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </div>
      <div className="card scroll">
        {list.length ? (
          <table className="t cards">
            <thead><tr><th>Name</th>{more ? null : <th>Version</th>}<th>Status</th>{more ? null : <th>Read by</th>}<th>Full days</th>{more ? <><th>Weigh-ins</th><th>Goal</th><th>Graph</th><th>Free until</th></> : null}<th>Last entry</th><th>AI this month</th><th /></tr></thead>
            <tbody>{[...list].sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name)).map((p) => {
              const x = p.food === 'assistant' ? t?.testers.find((y) => y.id === p.id) : undefined, c = p.food === 'coaching' ? d.clients.find((y) => y.id === p.id) : undefined;
              const [label, tone] = x ? status(x) : [STATE[p.state], p.state === 'on' ? 'p-te' : p.state === 'waiting' ? 'p-or' : ''], last = x?.lastEntry ?? c?.usage.lastEntry, cost = x?.monthCostUsd ?? c?.spentUsd;
              return (
                <tr key={p.id}>
                  <td><b>{p.name}</b>{p.workouts ? null : <div className="note">workouts off</div>}{x?.lowWeight ? <div className="note" style={{ color: 'inherit', fontWeight: 700 }}>Low weight, talk with them</div> : null}</td>
                  {more ? null : <td><span className={`pill ${p.food === 'assistant' ? 'p-te' : ''}`}>{FOOD[p.food]}</span></td>}<td className="end"><span className={`pill ${tone}`}>{label}</span></td>
                  {more ? null : <td data-l="Read by">{p.food === 'assistant' ? firstNames(d.readers.filter((r) => r.id !== p.id)) : c?.coachName ? `Only ${c.coachName.split(' ')[0]}` : '–'}</td>}
                  <td data-l="Full days">{x?.days ? `${x.fullDays} of ${x.days}` : c?.usage.possibleDays ? `${c.usage.completeDays} of ${c.usage.possibleDays}` : '–'}</td>
                  {more ? <><td data-l="Weigh-ins">{x?.days ? x.weighIns : '–'}</td><td data-l="Goal">{x?.goal ? GOAL[x.goal] : '–'}</td><td data-l="Graph">{x?.graph ? GRAPH[x.graph] : '–'}</td><td data-l="Free until">{x ? shortDay(x.until) : '–'}{x?.ownUntil ? <div className="note">set for them</div> : null}</td></> : null}
                  <td data-l="Last entry">{last ? since(last) : '–'}</td><td data-l="AI this month">{cost ? usd(cost) : '–'}</td>
                  <td><span className="row" style={{ flexWrap: 'nowrap' }}>{x?.canRead || c?.mine ? <Link className="b g sm" href={`/food?a=${p.id}`}>{p.state === 'waiting' ? 'Answers' : 'Journal'}</Link> : null}<Link className="b g sm" href={`/members?m=${p.id}&food=change`} aria-label={`Change what ${p.name} has`}>Change</Link></span></td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <div className="note">Nobody here yet. Turn it on for someone above, or for a whole challenge in Settings.</div>}
      </div>
      {show === 'coaching' && d.clients.length ? <CoachingUse d={d} onDays={onDays} /> : null}
    </>
  );
}

function Answers({ d }: { d: CoachFoodTest }) {
  return (
    <div className="card">
      <h2>What people say got in their way</h2>
      <div className="note">Every answer from "Your week", newest first.</div>
      {d.answers.map((a) => <div className="item" key={a.id}><div style={{ whiteSpace: 'pre-wrap' }}>{a.text}</div><div className="note"><Link href={`/food?a=${a.athleteId}`}>{a.name}</Link> · week of {shortDay(a.week)}</div></div>)}
      {!d.answers.length ? <div className="note">Nothing yet. The first "Your week" comes on the Monday after someone has written on three days.</div> : null}
    </div>
  );
}

/** Spent, the limit, and where it is heading. */
function Money({ s, canChange, busy, onRaise }: { s: FoodSpending; canChange: boolean; busy: boolean; onRaise: (usd: number) => void }) {
  const share = s.limitUsd > 0 ? Math.min(100, (s.spentUsd / s.limitUsd) * 100) : 100;
  return (
    <div className="fj-cmp">
      <div><b style={{ fontSize: 20 }}>{usd(s.spentUsd)}</b> of ${s.limitUsd} for AI this month</div>
      <div className="fj-meter" role="img" aria-label={`${Math.round(share)}% of the limit used`}><i style={{ width: `${share}%`, background: s.level === 'ok' ? undefined : 'var(--or)' }} /></div>
      <div className="note">{forecast(s)}</div>
      {canChange && s.suggestedUsd ? <div><button className="b sm" type="button" disabled={busy} onClick={() => onRaise(s.suggestedUsd!)}>Raise it to ${s.suggestedUsd}</button></div> : null}
    </div>
  );
}

function Settings({ d, t, done }: { d: CoachCompanion; t: CoachFoodTest; done: Done }) {
  const save = useSetCoachFoodTest(), whole = useSetCoachFoodChallenge(), model = useSetCompanionModel(), refresh = useRefreshJournal(), r = useRaise(done), l = t.limits, ai = d.ai;
  const [f, setF] = useState({ monthLimitUsd: String(l.monthLimitUsd), personLimitUsd: String(l.personLimitUsd), until: l.until }), [limit, setLimit] = useState(String(ai.monthLimitUsd));
  const off = !t.canChange || save.isPending, put = (data: CoachFoodTestLimitsInput) => save.mutate({ data }, done);
  const changed = f.monthLimitUsd !== String(l.monthLimitUsd) || f.personLimitUsd !== String(l.personLimitUsd) || f.until !== l.until;
  const field = (k: keyof typeof f, label: string, type: 'number' | 'date', max?: number) => <label className="f">{label}<input className="in" type={type} min={type === 'number' ? 0 : undefined} max={max} required value={f[k]} disabled={off} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  const noEmail = t.coaches.filter((c) => (c.id === l.coachId || c.id === l.backupId) && !c.hasEmail);
  const turn = (c: CoachFoodTest['challenges'][number], on: boolean) => { if (window.confirm(on ? `Give Food Assistant to everyone in ${c.name} (${c.people} ${c.people === 1 ? 'person' : 'people'} now)? The Food tab appears in their app at once.` : `Stop giving Food Assistant to ${c.name}? People who have not started lose the Food tab. People who started go on.`)) whole.mutate({ data: { challengeId: c.id, on } }, done); };
  return (
    <div className="grid" style={{ alignItems: 'start' }}>
      <div className="card">
        <h2>Food Assistant</h2>
        <Money s={t.spending} canChange={t.canChange} busy={r.busy} onRaise={(n) => r.raise('assistant', n)} />
        <label className="f">Reads everything and talks with people<select className="in" value={l.coachId ?? ''} disabled={off} onChange={(e) => put({ coachId: e.target.value })}><option value="" disabled>Choose</option>{t.coaches.map((c) => <option key={c.id} value={c.id} disabled={c.id === l.backupId}>{c.name}</option>)}</select></label>
        <label className="f">Backup: reads everything, gets a copy of alerts<select className="in" value={l.backupId ?? ''} disabled={off} onChange={(e) => put({ backupId: e.target.value || null })}><option value="">Nobody</option>{t.coaches.map((c) => <option key={c.id} value={c.id} disabled={c.id === l.coachId}>{c.name}</option>)}</select></label>
        <div className="note">People agree to these two by name, so a change here is for people who get it from now on.</div>
        {noEmail.length ? <div className="warnbox">{noEmail.map((c) => c.name).join(' and ')} has no email in the app, so alerts only show here and in Needs you. Add one in Members.</div> : null}
        <b>Whole challenges</b>
        {t.challenges.map((c) => (
          <Switch key={c.id} label={`Give Food Assistant to everyone in ${c.name}`} on={c.on} disabled={!t.canChange || whole.isPending || (!c.on && !l.coachId)} onChange={(on) => turn(c, on)}
            note={c.on ? `${c.assistant} of ${c.people} have it, ${c.started} started.${c.coaching ? ` ${c.coaching} with 1:1 coaching.` : ''}${c.turnedOff ? ` Turned off for ${c.turnedOff}.` : ''}${c.under18 ? ` ${c.under18} under 18, without it.` : ''} Whoever joins later gets it too.` : `${c.people} ${c.people === 1 ? 'person' : 'people'} now, and whoever joins later. They get the Food tab and a card on Today at once; each one agrees and answers the questions first.${c.under18 ? ` Not for the ${c.under18} under 18.` : ''}`} />
        ))}
        {!t.challenges.length ? <div className="note">No challenge is running or coming up.</div> : null}
        <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); put({ monthLimitUsd: Number(f.monthLimitUsd), personLimitUsd: Number(f.personLimitUsd), until: f.until }); }}>
          {field('until', 'Free until, for everyone', 'date')}{field('monthLimitUsd', 'AI limit for everyone together, dollars a month', 'number', 5000)}{field('personLimitUsd', 'AI limit per person, dollars a month', 'number', 200)}
          <div className="note">You both get an email when a limit will be reached within a week at the current pace, at 80%, and when it is reached. At a limit people can still write, and safety messages still work.</div>
          <div><button className="b t sm" type="submit" disabled={off || !changed}>Save</button></div>
        </form>
        {save.isError || whole.isError ? <div className="warnbox" role="alert">{errText(save.error ?? whole.error, 'Could not save.')}</div> : null}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card">
          <h2>1:1 coaching</h2>
          <Money s={ai.spending} canChange={d.canSetUp} busy={r.busy} onRaise={(n) => r.raise('coaching', n)} />
          <div className="note">The coach is chosen for each client in Members.</div>
          <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); model.mutate({ data: { monthLimitUsd: Number(limit) } }, { onSuccess: refresh }); }}>
            <label className="f">AI limit for all clients together, dollars a month<input className="in" type="number" min={0} max={2000} required value={limit} disabled={!d.canSetUp} onChange={(e) => setLimit(e.target.value)} /></label>
            <div><button className="b t sm" type="submit" disabled={!d.canSetUp || model.isPending || Number(limit) === ai.monthLimitUsd}>Save</button></div>
          </form>
        </div>
        <div className="card">
          <h2>Both</h2>
          <label className="f">Claude model for new entries<select className="in" value={ai.model} disabled={!d.canSetUp || model.isPending} onChange={(e) => model.mutate({ data: { model: e.target.value } }, { onSuccess: refresh })}>{ai.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <div className="note">To compare on real entries, open one and press "Compare models". The person never sees the comparison.</div>
          {ai.foodDataOn ? null : <div className="warnbox">USDA food values are not connected (USDA_API_KEY), so all estimates are Claude's own guess.</div>}
          {ai.emailOn ? null : <div className="warnbox">Email is not set up, so alerts only show in Needs you, and there are no warnings about limits and no evening email.</div>}
          {model.isError ? <div className="warnbox" role="alert">{errText(model.error, 'Could not save.')}</div> : null}
        </div>
      </div>
    </div>
  );
}

type Pattern = CoachFoodTest['patterns'][number];
const EMPTY = { name: '', sees: '', whyEn: '', whyRu: '' };
function Patterns({ d, done }: { d: CoachFoodTest; done: Done }) {
  const save = useSetCoachFoodPattern(), [adding, setAdding] = useState(false);
  return (
    <div className="card">
      <div className="row sp"><h2>What "Your week" looks for</h2>{d.canChange && !adding ? <button className="b g sm" type="button" onClick={() => setAdding(true)}>Add a pattern</button> : null}</div>
      <div className="note">Only for Food Assistant. Every Monday it looks for these patterns in the last seven days. The first one that clearly fits wins, so the order matters. The person sees what was noticed, why it matters, and two of the ideas to choose from. If nothing fits, there is no suggestion that week.</div>
      {!d.patterns.some((p) => p.active) ? <div className="warnbox">No pattern is on yet, so "Your week" comes without a suggestion.</div> : null}
      {adding ? <PatternForm start={EMPTY} busy={save.isPending} onCancel={() => setAdding(false)} onSave={(v) => save.mutate({ data: v }, { onSuccess: (x) => { setAdding(false); done.onSuccess(x); } })} /> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
      {d.patterns.map((p, n) => <PatternItem key={p.id} p={p} n={n} canChange={d.canChange} done={done} />)}
    </div>
  );
}

function PatternForm({ start, busy, onSave, onCancel, onRemove }: { start: typeof EMPTY; busy: boolean; onSave: (v: typeof EMPTY) => void; onCancel: () => void; onRemove?: () => void }) {
  const [v, setV] = useState(start);
  const area = (k: 'sees' | 'whyEn' | 'whyRu', label: string, max: number) => <label className="f">{label}<textarea className="in" rows={k === 'sees' ? 3 : 2} required maxLength={max} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <form className="item" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <label className="f">Name, only for you<input className="in" required maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      {area('sees', 'What we see (for the assistant, English only)', 500)}
      <div className="grid">{area('whyEn', 'Why it matters, English (the person reads this)', 250)}{area('whyRu', 'Why it matters, Russian', 250)}</div>
      <div className="row"><button className="b t sm" type="submit" disabled={busy}>Save</button><button className="b g sm" type="button" onClick={onCancel}>Cancel</button>
        {onRemove ? <button className="b g sm" type="button" disabled={busy} onClick={() => { if (window.confirm('Remove this pattern and its ideas?')) onRemove(); }}>Remove it</button> : null}</div>
    </form>
  );
}

function PatternItem({ p, n, canChange, done }: { p: Pattern; n: number; canChange: boolean; done: Done }) {
  const save = useSetCoachFoodPattern(), idea = useSetCoachFoodIdea();
  const [open, setOpen] = useState(false), [editing, setEditing] = useState(false), [ed, setEd] = useState<{ id?: string; en: string; ru: string } | null>(null);
  const busy = save.isPending || idea.isPending, put = (data: Omit<Parameters<typeof save.mutate>[0]['data'], 'id'>, then?: () => void) => save.mutate({ data: { id: p.id, ...data } }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  const putIdea = (data: Parameters<typeof idea.mutate>[0]['data'], then?: () => void) => idea.mutate({ data }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  const form = ed ? (
    <form className="item" onSubmit={(e) => { e.preventDefault(); putIdea(ed.id ? ed : { patternId: p.id, ...ed }, () => setEd(null)); }}>
      <label className="f">English<input className="in" required maxLength={200} value={ed.en} onChange={(e) => setEd({ ...ed, en: e.target.value })} /></label>
      <label className="f">Russian<input className="in" required maxLength={200} value={ed.ru} onChange={(e) => setEd({ ...ed, ru: e.target.value })} /></label>
      <div className="row"><button className="b t sm" type="submit" disabled={busy}>Save</button><button className="b g sm" type="button" onClick={() => setEd(null)}>Cancel</button>
        {ed.id ? <button className="b g sm" type="button" disabled={busy} onClick={() => putIdea({ id: ed.id, remove: true }, () => setEd(null))}>Remove it</button> : null}</div>
    </form>
  ) : null;
  return (
    <div className="item">
      <div className="row sp">
        <div style={{ flex: 1, minWidth: 220 }}><Switch label={`${n + 1}. ${p.name}`} note={`${p.ideas.length} ${p.ideas.length === 1 ? 'idea' : 'ideas'}${p.shown ? ` · came up ${p.shown} ${p.shown === 1 ? 'time' : 'times'}` : ''}`} on={p.active} disabled={!canChange || busy} onChange={(active) => put({ active })} /></div>
        <span className="row">{canChange && n > 0 ? <button className="b g sm" type="button" disabled={busy} aria-label={`Move up: ${p.name}`} onClick={() => put({ up: true })}>Move up</button> : null}<button className="b g sm" type="button" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'}: ${p.name}`} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</button></span>
      </div>
      {save.isError || idea.isError ? <div className="warnbox" role="alert">{errText(save.error ?? idea.error, 'Could not save.')}</div> : null}
      {!open ? null : editing ? <PatternForm start={{ name: p.name, sees: p.sees, whyEn: p.whyEn, whyRu: p.whyRu }} busy={busy} onCancel={() => setEditing(false)} onSave={(v) => put(v, () => setEditing(false))} onRemove={() => put({ remove: true })} /> : (
        <>
          <div><div className="note">What we see (for the assistant)</div>{p.sees}</div>
          <div><div className="note">Why it matters (the person reads this)</div>{p.whyEn}<div className="note">{p.whyRu}</div></div>
          {canChange ? <div><button className="b g sm" type="button" onClick={() => setEditing(true)}>Change these texts</button></div> : null}
          <b>Ideas</b>
          <div className="note">The person gets the first two that fit how they eat. The assistant sees that from their journal and from what they told us they never eat.</div>
          {p.ideas.map((i, k) => (ed?.id === i.id ? <div key={i.id}>{form}</div> : (
            <div className="row sp" key={i.id}>
              <div style={{ flex: 1, minWidth: 220 }}><b>{i.en}</b><div className="note">{i.ru}{i.shown ? ` · offered ${i.shown}, chosen ${i.accepted}` : ''}</div></div>
              {canChange ? <span className="row">{k > 0 ? <button className="b g sm" type="button" disabled={busy} aria-label={`Move up: ${i.en}`} onClick={() => putIdea({ id: i.id, up: true })}>Move up</button> : null}<button className="b g sm" type="button" aria-label={`Change: ${i.en}`} onClick={() => setEd({ id: i.id, en: i.en, ru: i.ru })}>Change</button></span> : null}
            </div>
          )))}
          {ed && !ed.id ? form : canChange && !ed ? <div><button className="b g sm" type="button" onClick={() => setEd({ en: '', ru: '' })}>Add an idea</button></div> : null}
        </>
      )}
    </div>
  );
}

/** Messages that don't belong in a food journal: it's fine, a warning, or the assistant off. The app already answered politely. */
export function Misuse({ athleteId, name, full, items, warnings, draft }: { athleteId: string; name: string; full?: string; items: { id: string; label: string; text: string | null; createdAt: string }[]; warnings: number; draft: string }) {
  const { done } = usePage(), act = useCoachJournalAction();
  const [text, setText] = useState<string | null>(null);
  const go = (data: { action: 'closeAlert' | 'warn' | 'switchOff'; id?: string; text?: string }, then?: () => void) => act.mutate({ data: { athleteId, ...data } }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  return (
    <div className="card" role="alert">
      <div className="row sp"><h2>{full ? `Messages to check: ${full}` : 'Messages to check'}</h2><span className={`pill ${warnings ? 'p-or' : ''}`}>{warnings ? `Warned ${warnings === 1 ? 'once' : `${warnings} times`}` : 'No warning yet'}</span></div>
      <div className="note">The app gave a short, polite answer and nothing else. Claude can misread a message, so please look before you warn anyone.</div>
      {items.map((i) => (
        <div className="item" key={i.id}><div className="row sp">
          <div style={{ flex: 1, minWidth: 220 }}><div style={{ whiteSpace: 'pre-wrap' }}>{i.text ?? '(the entry was deleted)'}</div><div className="note">{i.label}, {since(i.createdAt)}</div></div>
          <button className="b g sm" type="button" disabled={act.isPending} onClick={() => go({ action: 'closeAlert', id: i.id, text: 'Nothing wrong with it' })}>It's fine</button>
        </div></div>
      ))}
      {text === null ? (
        <div className="row"><button className="b sm" type="button" onClick={() => setText(draft)}>Write a warning</button><button className="b g sm" type="button" disabled={act.isPending} onClick={() => { if (window.confirm(`Switch the assistant off for ${name}? They can still write, but Claude won't read or answer. You can switch it on again in their journal.`)) go({ action: 'switchOff' }); }}>Switch the assistant off</button><Link className="b g sm" href={`/food?a=${athleteId}`}>Open the journal</Link></div>
      ) : (
        <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); go({ action: 'warn', text }, () => setText(null)); }}>
          <label className="f">Your warning to {name}<textarea className="in" rows={4} required maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="note">Only {name} sees it, at the top of Food.</div>
          <div className="row"><button className="b sm" type="submit" disabled={act.isPending || !text.trim()}>Send the warning</button><button className="b g sm" type="button" onClick={() => setText(null)}>Cancel</button></div>
        </form>
      )}
      {act.isError ? <div className="warnbox" role="alert">{errText(act.error, 'That did not work. Try again.')}</div> : null}
    </div>
  );
}

/** In one person's journal, in place of a 1:1 client's settings. */
export function TesterCard({ d }: { d: CoachJournal }) {
  const { done } = usePage(), save = useSetCoachFoodTester(), t = d.test!, name = d.client.name.split(' ')[0]!;
  const [until, setUntil] = useState(t.until);
  const put = (data: { until?: string | null; goal?: 'lose' | 'stay' | 'gain' }) => save.mutate({ data: { athleteId: d.client.id, ...data } }, done);
  return (
    <div className="card">
      <h2>Food Assistant</h2>
      <div className="note">{t.readers.map((r) => r.name.split(' ')[0]).join(' and ')} read this. {name} chose the goal and can pause or stop at any time.{t.heightCm ? ` Height ${Math.floor(Math.round(t.heightCm / 2.54) / 12)}' ${Math.round(t.heightCm / 2.54) % 12}" (${Math.round(t.heightCm)} cm).` : ''}</div>
      <label className="f">Goal<select className="in" value={d.settings.goalBand ?? ''} disabled={save.isPending} onChange={(e) => put({ goal: e.target.value as 'stay' })}><option value="" disabled>None</option><option value="lose">Lose body fat slowly</option><option value="stay">Stay as they are</option><option value="gain">Gain slowly</option></select></label>
      <form className="row" onSubmit={(e) => { e.preventDefault(); put({ until }); }}>
        <label className="f">Free until<input className="in" type="date" required value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <button className="b t sm" type="submit" style={{ alignSelf: 'flex-end' }} disabled={save.isPending || until === t.until}>Save</button>
        {t.ownUntil ? <button className="b g sm" type="button" style={{ alignSelf: 'flex-end' }} disabled={save.isPending} onClick={() => save.mutate({ data: { athleteId: d.client.id, until: null } }, { onSuccess: (x) => { done.onSuccess(x); const me = x.testers.find((y) => y.id === d.client.id); if (me) setUntil(me.until); } })}>Same as everyone</button> : null}
      </form>
      <div className="note">{t.ownUntil ? 'This date is only for them.' : 'The date for everyone. A date you save here is only for them.'} The app itself still needs a membership after the challenge.</div>
      {save.isSuccess ? <div className="okbox" role="status">Saved.</div> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
    </div>
  );
}

export function TesterWeeks({ d }: { d: CoachJournal }) {
  const { done } = usePage(), save = useSetCoachFoodTester();
  const t = d.test!, name = d.client.name.split(' ')[0]!, writing = t.writing === 'now', choice = (w: (typeof t.weeks)[number], n: number) => w.ideaReply === (n ? 'second' : 'yes');
  return (
    <>
      <div className="card">
        <div className="row sp"><h2>Your week</h2><button className="b g sm" type="button" disabled={save.isPending || writing || t.state !== 'on' || d.hold} onClick={() => save.mutate({ data: { athleteId: d.client.id, week: true } }, done)}>{writing ? 'Writing…' : 'Write it now'}</button></div>
        <div className="note">It comes on Mondays after a week with at least three days written. "Write it now" uses the last seven days, today included, takes the place of this week's, and {name} sees it at once.</div>
        {writing ? <div className="okbox" role="status">Being written, this takes up to a minute.</div> : t.writing === 'failed' ? <div className="warnbox">The last one could not be written.</div> : null}
        {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'That did not work. Try again.')}</div> : null}
      </div>
      {t.weeks.map((w) => (
        <div className="card" key={w.id}>
          <h2>Monday, {shortDay(w.week)}</h2>
          <div><span className="note">What went well: </span>{w.well}</div>
          {w.standsOut ? <div><span className="note">What we noticed: </span>{w.standsOut}</div> : null}
          {w.why ? <div><span className="note">Why it matters: </span>{w.why}</div> : null}
          {w.ideas.map((idea, n) => <div key={idea}><span className="note">To choose: </span>{idea} {choice(w, n) ? <span className="pill p-te">Will try it</span> : null}</div>)}
          {!w.ideas.length ? <div className="note">No suggestion: no pattern that is on fit these days.</div> : w.ideaReply === 'no' ? <div className="note">Chose neither.</div> : !w.ideaReply ? <div className="note">No answer yet.</div> : null}
          {w.blocker ? <div className="okbox"><b>What got in {name}'s way:</b> {w.blocker}</div> : null}
        </div>
      ))}
    </>
  );
}

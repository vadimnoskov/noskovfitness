/** "Your balance" for the coach (decision 0056): the client's graph with the calories behind it. */
import { useState } from 'react';
import type { CoachJournal } from '@workspace/api-client-react';
import { balanceZone } from '@workspace/fitness-core';
import { shortDay } from './format';

const COLORS = { green: ['#F5A23C', '#F0CF6A', '#A5D08F', '#8CC9BC', '#6FA8DC'], cream: ['#F5A23C', '#F6CB92', '#F6EFE1', '#B3CBDF', '#6FA8DC'], grey: ['#D2CCC3', '#E0DBD3', '#EDE9E2', '#DFDDD9', '#CFCFCD'] };
const GOAL = { lose: 'Outlined: the goal, lose body fat slowly', stay: 'Outlined: the goal, stay', gain: 'Outlined: the goal, gain slowly' };
const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const INK = '#1A1A1A';
const near = (n: number) => (Math.round(n / 50) * 50).toLocaleString('en-US');
const range = (r: { low: number; high: number }) => (near(r.low) === near(r.high) ? `About ${near(r.low)} a day` : `${near(r.low)} to ${near(r.high)} a day`);
const ZONE = { much_less: 'quite a bit less than they use', less: 'a little less than they use', even: 'about as much as they use', more: 'a little more than they use', much_more: 'quite a bit more than they use' };
const where = (v: number) => ZONE[balanceZone(v)];

export function BalanceView({ d, name, onSettings }: { d: CoachJournal; name: string; onSettings: () => void }) {
  const [at, setAt] = useState<number | null>(null);
  const b = d.balance, t = d.trend, unit = d.client.units, waiting = b.state === 'gathering';
  const W = 640, H = 300, x = (i: number) => 14 + ((W - 28) * i) / (b.days - 1), y = (v: number) => H / 2 - v * (H / 2) * 0.94, step = (W - 28) / (b.days - 1);
  const colors = COLORS[b.colors].map((c, i) => mix(COLORS.grey[i]!, c, b.strength)), last = b.points.reduce((a, p, i) => (p.line !== null ? i : a), -1), p = at === null ? null : b.points[at];
  const hidden = { pregnant: `${name} doesn't see this: pregnant or breastfeeding.`, eating_disorder: `${name} doesn't see this: eating disorder, now or before.`, no_weight: 'Weight is switched off, so there is no graph.', setting: `Only you see this. You can change that in Settings.`, alert: `${name}'s graph is resting until you have closed the alert and started the Companion again.` };
  const sure = waiting ? 'Not enough for a line yet: the dots only mark the days, not a side.' : b.state === 'fading' ? 'Getting old: little new lately.' : b.state === 'pattern' ? `Only the pattern: too early to say which side. ${name} sees no side and no goal band yet.` : b.state === 'early' ? 'An early guess.' : 'Fairly sure.';
  const rows: [string, string][] = [
    ['Maintenance, in logged calories', b.maintenance ? range(b.maintenance) : 'Not known yet'],
    ['Logged, last seven days', b.logged ? `${range(b.logged)} (${b.loggedDays} full ${b.loggedDays === 1 ? 'day' : 'days'})` : 'No full days'],
    ['Weight trend', t ? (Math.abs(t.perWeek) < 0.2 ? 'Steady' : `About ${Math.abs(t.perWeek)} ${unit} ${t.perWeek > 0 ? 'up' : 'down'} a week`) : 'Too early to say'],
    ['How sure it is', `${b.fullDays} full days and ${b.weighIns} weigh-ins in six weeks. ${sure}`],
  ];
  return (
    <div className="card">
      <div className="row sp"><h2>Balance</h2><span className="note" aria-live="polite">{p ? `${shortDay(p.date)}: ${p.line === null ? 'no average' : where(p.line)}${p.full ? '' : ', not a full day'}` : b.latest === null ? '' : b.sided ? `Lately ${where(b.latest)}` : 'Which side: too early to say'}</span></div>
      {b.hidden ? <div className={b.hidden === 'alert' ? 'warnbox' : 'note'}>{hidden[b.hidden]}</div> : null}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Balance graph. ${b.latest === null ? 'Not enough days yet.' : `Lately ${where(b.latest)}.`}`} style={{ width: '100%', maxWidth: 760, borderRadius: 14, display: 'block' }} onMouseLeave={() => setAt(null)}>
        <defs><linearGradient id="balance-zones" x1="0" y1="0" x2="0" y2="1">{colors.map((c, i) => <stop key={c} offset={i / 4} stopColor={c} />)}</linearGradient></defs>
        <rect width={W} height={H} fill="url(#balance-zones)" />
        {b.band ? <rect x="5" y={y(b.band.high)} width={W - 10} height={y(b.band.low) - y(b.band.high)} rx="9" fill="#fff" fillOpacity=".28" stroke={INK} strokeOpacity={waiting ? 0.3 : 0.75} strokeWidth="1.5" /> : null}
        <text x="14" y="24" fontSize="14" fontWeight="500" fill={INK}>Eating more than they use</text><text x="14" y={H - 13} fontSize="14" fontWeight="500" fill={INK}>Eating less than they use</text>
        {b.points.map((v, i) => <g key={v.date} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
          <rect x={x(i) - step / 2} width={step} height={H} fill={INK} fillOpacity={at === i ? 0.07 : 0} />
          {waiting ? <circle cx={x(i)} cy={H / 2} r="4" fill={v.full ? INK : 'none'} fillOpacity=".55" stroke={INK} strokeOpacity=".55" /> : null}
          {v.day !== null ? <circle cx={x(i)} cy={y(v.day)} r="3" fill={INK} fillOpacity=".25" /> : null}
          {v.line !== null ? <circle cx={x(i)} cy={y(v.line)} r="2.7" fill={INK} /> : null}
        </g>)}
        {last >= 0 && b.state !== 'fading' ? <circle cx={x(last)} cy={y(b.points[last]!.line!)} r="8" fill={INK} stroke="#fff" strokeWidth="3" pointerEvents="none" /> : null}
      </svg>
      {b.points[0] ? <div className="row sp note" style={{ maxWidth: 760 }}><span>{shortDay(b.points[0].date)}</span>{b.goal ? <span>{GOAL[b.goal]}</span> : null}<span>{waiting ? `${Math.min(b.fullDays, b.needFullDays)} of ${b.needFullDays} full days, ${Math.min(b.weighIns, b.needWeighIns)} of ${b.needWeighIns} weigh-ins` : `to ${shortDay(b.points.at(-1)!.date)}`}</span></div> : null}
      <table className="t"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td><b>{v}</b></td></tr>)}</tbody></table>
      <div className="note">Maintenance is measured from this person's own full days and weight, so steady under-logging cancels out. Use it to compare, not as a real calorie need. The line stops at a floor: eating less and less is never drawn as going further.{d.settings.goalBand ? '' : ' No goal band is set yet.'}</div>
      <div><button className="b g sm" type="button" onClick={onSettings}>{d.settings.goalBand ? 'Change the goal band or who sees it' : 'Set the goal band'}</button></div>
    </div>
  );
}

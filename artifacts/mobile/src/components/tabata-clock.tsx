import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Small } from '@/components/ui';
import { DemoStrip } from '@/components/demos';
import { beep, unlockSound } from '@/lib/beep';
import { useI18n } from '@/lib/i18n';
import type { AppDemo } from '@workspace/api-zod';

export const TABATA = { work: 20, rest: 10, rounds: 8, between: 60, lead: 10 };

/**
 * How many Tabatas a workout's text asks for, or null when it is not a Tabata: "Tabata:" = 1, "Tabata, 4 times:" = 4,
 * "Tabata x4 (...)" = 4. Several movements each get a Tabata of their own ("Tabata This"), so the count is never fewer
 * than the movements.
 */
export function tabataSets(head: string | undefined, movements: number): number | null {
  const m = head?.match(/^\s*tabata\b(?:[^\d\n]*?(?:,\s*(\d+)\s+times|\bx\s*(\d+)))?/i);
  if (!m) return null;
  const n = Number(m[1] ?? m[2] ?? 1);
  return Math.max(n, movements, 1);
}

export type Interval = { kind: 'work' | 'rest' | 'between'; sec: number; set: number; round: number };

/** The whole Tabata clock as intervals: 8 × (20 s work, 10 s rest) per Tabata, a minute between Tabatas, ending on the last work. */
export function tabataPlan(sets: number): Interval[] {
  const out: Interval[] = [];
  for (let s = 0; s < sets; s++) {
    for (let r = 1; r <= TABATA.rounds; r++) {
      out.push({ kind: 'work', sec: TABATA.work, set: s, round: r });
      const lastOfSet = r === TABATA.rounds;
      if (!lastOfSet) out.push({ kind: 'rest', sec: TABATA.rest, set: s, round: r });
      else if (s < sets - 1) out.push({ kind: 'between', sec: TABATA.between, set: s, round: r });
    }
  }
  return out;
}

/** Where the clock is after `elapsed` seconds: the interval, seconds left in it, or done. */
export function tabataAt(plan: Interval[], elapsed: number): { i: number; left: number } | null {
  let t = elapsed;
  for (let i = 0; i < plan.length; i++) {
    if (t < plan[i]!.sec) return { i, left: plan[i]!.sec - t };
    t -= plan[i]!.sec;
  }
  return null;
}

/**
 * The Tabata clock (on the workout clock screen when the workout is a Tabata): a 10-second "Get ready", then 8 rounds
 * of 20 seconds work and 10 seconds rest, with 3-2-1 beeps before every switch, a high "Go" beep when work starts and
 * a lower one when rest starts. Shows Round n/8, the movement, and what comes next. Several Tabatas get a minute's
 * rest between them. At the end, Finish opens the log for the one score, as before.
 */
export function TabataClock({ sets, movements, demos, screenOn, onStart, onFinish }: { sets: number; movements: string[]; demos?: AppDemo[]; screenOn: boolean; onStart: () => void; onFinish: () => void }) {
  const { c } = useTheme();
  const { t: tx } = useI18n();
  const [plan] = useState(() => tabataPlan(sets));
  const total = plan.reduce((a, p) => a + p.sec, 0) + TABATA.lead;
  const [base, setBase] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const lastBeep = useRef('');

  const running = startedAt !== null;
  const elapsed = Math.min(total, base + (running ? (Date.now() - startedAt) / 1000 : 0));
  const inLead = elapsed < TABATA.lead;
  const at = inLead ? null : tabataAt(plan, elapsed - TABATA.lead);
  const done = !inLead && at === null;
  const cur = at ? plan[at.i]! : null;
  const left = inLead ? TABATA.lead - elapsed : at?.left ?? 0;
  const whole = Math.ceil(left - 1e-6);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);

  // Beeps: 3, 2, 1 before each switch, then "Go" when work starts or the rest sound when rest starts.
  useEffect(() => {
    if (!running) return;
    if (done) { if (lastBeep.current !== 'end') { lastBeep.current = 'end'; beep('go'); } setBase(total); setStartedAt(null); return; }
    const where = inLead ? 'lead' : String(at!.i);
    if (whole >= 1 && whole <= 3) {
      const key = `${where}:${whole}`;
      if (lastBeep.current !== key && left <= whole && left > whole - 0.35) { lastBeep.current = key; beep('tick'); }
    }
    const startKey = `start:${where}`;
    if (!inLead && lastBeep.current !== startKey && cur && left > cur.sec - 0.35) {
      lastBeep.current = startKey;
      beep(cur.kind === 'work' ? 'go' : 'rest');
    }
  });

  const toggle = () => {
    if (running) { setBase(elapsed); setStartedAt(null); return; }
    unlockSound(); onStart();
    setStartedAt(Date.now());
  };
  const reset = () => { setBase(0); setStartedAt(null); lastBeep.current = ''; };

  const mv = (set: number) => movements.length ? movements[set % movements.length]! : '';
  const working = cur?.kind === 'work';
  const tone = done ? c.accent : inLead ? c.card : working ? c.accent : c.teal;
  const ink = done || working ? c.accentInk : inLead ? c.ink : '#FFFFFF';
  const label = done ? tx('Done!') : inLead ? tx('Get ready') : working ? tx('Work') : cur?.kind === 'between' ? tx('Rest before the next Tabata') : tx('Rest');
  const round = cur ? cur.round : inLead ? 1 : TABATA.rounds;
  const set = cur ? cur.set : inLead ? 0 : sets - 1;
  const nextMove = cur && cur.kind === 'between' ? mv(set + 1) : mv(set);
  const started = elapsed > 0;
  const remaining = Math.max(0, total - elapsed);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 10, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ backgroundColor: tone, borderRadius: 24, paddingVertical: 18, paddingHorizontal: 16, alignItems: 'center', gap: 4, borderWidth: inLead ? 1 : 0, borderColor: c.line }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, letterSpacing: 1, color: ink, textTransform: 'uppercase' }}>{label}</Text>
          <Text accessibilityRole="timer" accessibilityLiveRegion="polite" accessibilityLabel={`${label} ${whole}`}
            style={{ fontFamily: fonts.bold, fontSize: 112, lineHeight: 124, color: ink, fontVariant: ['tabular-nums'] }}>{done ? '✓' : String(whole)}</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 24, color: ink, fontVariant: ['tabular-nums'] }}>
            {tx('Round {n}/{total}', { n: round, total: TABATA.rounds })}{sets > 1 ? ` · ${tx('Tabata {n} of {total}', { n: set + 1, total: sets })}` : ''}
          </Text>
          {!done && nextMove ? (
            <Text style={{ fontFamily: fonts.medium, fontSize: 18, color: ink, textAlign: 'center', marginTop: 4 }}>
              {working ? nextMove : `${tx('Next')}: ${nextMove}`}
            </Text>
          ) : null}
        </View>
        <Small style={{ textAlign: 'center' }}>
          {tx('20 s work, 10 s rest, 8 rounds')}{sets > 1 ? ` · ${tx('1 min between Tabatas')}` : ''} · {tx('{time} left', { time: `${Math.floor(remaining / 60)}:${String(Math.floor(remaining % 60)).padStart(2, '0')}` })}
          {screenOn ? ` · ${tx('the screen stays on')}` : ''}
        </Small>
        {!screenOn ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {done ? <Button style={{ flex: 2 }} title={tx('Finish')} onPress={onFinish} />
            : <Button style={{ flex: 2 }} kind={running ? 'quiet' : 'primary'} title={running ? tx('Pause') : started ? tx('Resume') : tx('Start clock')} onPress={toggle} />}
          {!running && started ? <Button style={{ flex: 1 }} kind="quiet" title={tx('Reset')} onPress={reset} /> : null}
        </View>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {movements.map((l, i) => (
          <View key={i} style={{ minHeight: 48, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center', backgroundColor: c.card,
            borderWidth: 2, borderColor: started && !done && set % movements.length === i ? c.accent : c.line }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 23, color: c.ink }}>{l}</Text>
          </View>
        ))}
        <DemoStrip demos={demos} />
        <Button kind="teal" title={tx('Finish and log')} onPress={onFinish} />
      </ScrollView>
    </View>
  );
}

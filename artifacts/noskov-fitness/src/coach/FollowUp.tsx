/**
 * Follow up (decision 0082): who to write to today, and why. People leave the list by themselves once they get in, train or
 * join. A message starts from a draft and goes out only when someone presses Send.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { useGetCoachFollowUp, getGetCoachFollowUpQueryKey, useCoachFollowUpAction, type CoachFollowUp, type CoachFollowUpActionInput } from '@workspace/api-client-react';
import { firstNameOf, showPhone } from '@workspace/fitness-core';
import { errorOf } from './People';
import { Drawer } from './Shell';

type Group = CoachFollowUp['groups'][number]; type Who = Group['people'][number];
const APP = 'https://app.noskovfitness.com/app/';
const ABOUT: Record<Group['reason'], [string, string]> = {
  planned: ['You planned to write', 'The day you chose has come.'],
  stuck: ["Joined, but hasn't got in", 'They may be stuck.'],
  started: ["Got in, but hasn't trained", 'A first workout is the hardest one.'],
  quiet: ['Went quiet', 'No workout for five days or more.'],
  interested: ['Interested', "Clicked an email, and hasn't joined."],
  left: ['Left', 'In the last month. One question can teach us a lot.'],
};
const DRAFT: Record<Group['reason'], { en: [string, string]; ru: [string, string] }> = {
  planned: { en: ['', ''], ru: ['', ''] },
  stuck: { en: ['Need a hand getting in?', `You signed up, but it looks like you haven't been inside yet. Did something get in the way?\n\nThis page shows how to put the app on your phone, step by step: ${APP}home-icon?l=en\n\nIf you're stuck, reply with a screenshot and we'll help you.`],
    ru: ['Помочь вам войти?', `Вы записались, но, похоже, ещё не заходили в приложение. Что-то помешало?\n\nЗдесь по шагам показано, как добавить его на телефон: ${APP}home-icon?l=ru\n\nЕсли не получается, ответьте на это письмо и приложите скриншот, поможем.`] },
  started: { en: ['Shall we pick your first one?', `How is it going? I saw you've been in the app but haven't done a workout yet.\n\nIs there something you're not sure about? Tell me what you have at home and how much time you have, and I'll suggest where to start.`],
    ru: ['Выберем первую тренировку?', `Как дела? Вижу, что вы заходили в приложение, но ещё не тренировались.\n\nЧто-то непонятно? Напишите, что у вас есть дома и сколько времени, и я подскажу, с чего начать.`] },
  quiet: { en: ['How are you?', `I haven't seen a workout from you in a few days. Is everything OK?\n\nIf it was a busy week, just do today's. If something hurts or doesn't suit you, tell me and we'll change it.`],
    ru: ['Как вы?', `Уже несколько дней не вижу ваших тренировок. Всё в порядке?\n\nЕсли неделя была тяжёлой, просто сделайте сегодняшнюю. Если что-то болит или не подходит, напишите, поменяем.`] },
  interested: { en: ['Any questions?', `I saw you had a look at what we're doing. Is there anything you'd like to ask before you try it?\n\nJust reply to this email.`],
    ru: ['Есть вопросы?', `Вижу, вам стало интересно, что мы делаем. Может быть, хотите что-то спросить, прежде чем попробовать?\n\nПросто ответьте на это письмо.`] },
  left: { en: ['One question', `Thank you for training with us. Would you tell me why you stopped? One line is enough. It helps us make this better.\n\nYour results are saved if you ever want to come back.`],
    ru: ['Один вопрос', `Спасибо, что тренировались с нами. Напишите, пожалуйста, почему решили остановиться? Одной строчки достаточно. Так мы станем лучше.\n\nВаши результаты сохранены, если захотите вернуться.`] },
};
const draftFor = (r: Group['reason'], p: Who) => { const [subject, text] = DRAFT[r][p.lang], n = firstNameOf(p.name.includes('@') ? '' : p.name); return { subject, body: p.lang === 'ru' ? `Привет${n ? `, ${n}` : ''}!\n\n${text}\n\nОльга` : `Hi${n ? ` ${n}` : ''}!\n\n${text}\n\nOlga` }; };

export default function FollowUp() {
  const client = useQueryClient(), q = useGetCoachFollowUp({ query: { queryKey: getGetCoachFollowUpQueryKey(), staleTime: 0 } }), act = useCoachFollowUpAction(), d = q.data;
  const [writing, setWriting] = useState<{ p: Who; reason: Group['reason'] } | null>(null), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  if (!d) return <><h1>Follow up</h1><p className="sub">{q.isError ? "Couldn't load it. Try again in a minute." : 'Loading…'}</p></>;
  const n = d.groups.reduce((s, g) => s + g.people.length, 0);
  const run = async (data: CoachFollowUpActionInput, text: string) => { try { client.setQueryData(getGetCoachFollowUpQueryKey(), await act.mutateAsync({ data })); setSaid({ ok: true, text }); return true; } catch (e) { setSaid({ ok: false, text: errorOf(e) }); return false; } };
  return (
    <>
      <h1>Follow up</h1>
      <p className="sub">{n ? `${n} ${n === 1 ? 'person' : 'people'} to write to.` : 'Nobody to write to right now.'}</p>
      <div aria-live="polite">{said && !writing ? <div className={said.ok ? 'okbox' : 'warnbox'}>{said.text}</div> : null}</div>
      {d.groups.map((g) => (
        <section className="card" key={g.reason}>
          <h2>{ABOUT[g.reason][0]}</h2><p className="note">{ABOUT[g.reason][1]}</p>
          {g.people.map((p) => (
            <div key={p.key} className="row sp fu-row">
              <div className="fu-who"><Link href={`/people?p=${encodeURIComponent(p.key)}`}><b>{p.name}</b></Link><div className="note">{p.why}</div></div>
              <div className="row">
                {p.email && !p.stopped ? <button type="button" className="b t sm" onClick={() => { setSaid(null); setWriting({ p, reason: g.reason }); }}>Write</button> : p.phone ? <a className="b g sm" href={`sms:${p.phone}`}>Text {showPhone(p.phone)}</a> : null}
                <button type="button" className="b g sm" disabled={act.isPending} onClick={() => void run({ key: p.key, action: 'done', reason: g.reason }, g.reason === 'planned' ? `Done with ${p.name}.` : `Done with ${p.name}. They come back in two weeks if nothing changed.`)}>Done</button>
                <button type="button" className="b g sm" disabled={act.isPending} onClick={() => void run({ key: p.key, action: 'later', reason: g.reason }, `${p.name} will be back here in three days.`)}>Later</button>
              </div>
            </div>
          ))}
        </section>
      ))}
      <p className="note">People leave this list by themselves once they get in, train, or join. To write to someone on a certain day, open them in People and choose the day.</p>
      {writing ? <Write {...writing} busy={act.isPending} wrong={said && !said.ok ? said.text : null} onClose={() => setWriting(null)}
        onSend={async (m) => { if (await run({ key: writing.p.key, action: 'write', reason: writing.reason, ...m }, `Sent to ${writing.p.name}.`)) setWriting(null); }} /> : null}
    </>
  );
}

function Write({ p, reason, busy, wrong, onClose, onSend }: { p: Who; reason: Group['reason']; busy: boolean; wrong: string | null; onClose: () => void; onSend: (m: { subject: string; body: string }) => void }) {
  const [m, setM] = useState(() => draftFor(reason, p));
  return (
    <Drawer title={`Write to ${p.name}`} onClose={onClose}>
      <p className="sub">An email from Olga to {p.email}. Their answer goes to Olga.</p>
      <label className="f">Subject<input className="in" maxLength={200} value={m.subject} onChange={(e) => setM({ ...m, subject: e.target.value })} /></label>
      <label className="f">Message<textarea className="in" rows={14} maxLength={5000} value={m.body} onChange={(e) => setM({ ...m, body: e.target.value })} /></label>
      {wrong ? <div className="warnbox" role="alert">{wrong}</div> : null}
      <div className="row"><button type="button" className="b" disabled={busy || !m.subject.trim() || !m.body.trim()} onClick={() => onSend(m)}>{busy ? 'Sending…' : 'Send'}</button><button type="button" className="b g" onClick={onClose}>Not now</button></div>
    </Drawer>
  );
}

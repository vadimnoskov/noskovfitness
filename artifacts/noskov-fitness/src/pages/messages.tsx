import { useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachInbox, getGetCoachInboxQueryKey, useGetCoachThread, getGetCoachThreadQueryKey, useCoachReply, useCoachDraftAction } from '@workspace/api-client-react';

const errOf = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'Something went wrong. Try again.';
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Coach console: Ask Coach questions from the phone app. Members waiting for an answer come first; open one to read
 * the thread and answer. The answer shows in their Coach tab. When a question waits, Claude's draft answer shows above
 * the answer box (decision 0035): the coach puts it in the box, edits it and sends it as their own, or discards it.
 */
export default function MessagesPage() {
  const who = new URLSearchParams(useSearch()).get('athlete');
  const inbox = useGetCoachInbox({ query: { queryKey: getGetCoachInboxQueryKey(), refetchInterval: 60_000 } });
  return (
    <div className="stack-form">
      <h1>Messages</h1>
      <p className="small">Questions members send from the Coach tab in the phone app. Your answer appears in their Coach tab.</p>
      <div className={who ? 'msgs one' : 'msgs'}>
        <section className="panel" aria-label="Conversations">
          {inbox.isLoading ? <p className="empty">Loading…</p> : null}
          {inbox.isError ? <p className="warn">{errOf(inbox.error)}</p> : null}
          {inbox.data && !inbox.data.threads.length ? <p className="empty">No questions yet.</p> : null}
          <ul className="msglist">
            {inbox.data?.threads.map((t) => (
              <li key={t.athlete.id}>
                <Link href={`/messages?athlete=${encodeURIComponent(t.athlete.id)}`} aria-current={who === t.athlete.id ? 'page' : undefined}>
                  <b>{t.athlete.name}</b> {t.waiting ? <span className="badge">waiting</span> : <span className="small">answered</span>} {t.waiting && t.drafted ? <span className="small">· draft ready</span> : null}
                  <span className="small clip">{t.last.fromCoach ? `${t.last.author.name}: ` : ''}{t.last.body}</span>
                  <span className="small">{when(t.last.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {who ? <Thread athleteId={who} /> : <section className="panel none"><p className="empty">Choose a conversation.</p></section>}
      </div>
    </div>
  );
}

function Thread({ athleteId }: { athleteId: string }) {
  const qc = useQueryClient();
  // While a question waits for Claude's draft, look again every 10 seconds.
  const t = useGetCoachThread({ athleteId }, { query: { queryKey: getGetCoachThreadQueryKey({ athleteId }), refetchInterval: (q) => (q.state.data?.waiting && q.state.data.draftsOn && !q.state.data.draft ? 10_000 : false) } });
  const refresh = () => { void qc.invalidateQueries({ queryKey: getGetCoachThreadQueryKey({ athleteId }) }); void qc.invalidateQueries({ queryKey: getGetCoachInboxQueryKey() }); };
  const reply = useCoachReply({ mutation: { onSuccess: refresh } });
  const draftAction = useCoachDraftAction({ mutation: { onSuccess: (data) => { qc.setQueryData(getGetCoachThreadQueryKey({ athleteId }), data); void qc.invalidateQueries({ queryKey: getGetCoachInboxQueryKey() }); } } });
  const [body, setBody] = useState('');
  const draft = t.data?.draft ?? null;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim() || reply.isPending) return;
    reply.mutate({ data: { athleteId, body } }, { onSuccess: () => setBody('') });
  };
  return (
    <section className="panel" aria-label="Conversation">
      {t.isLoading ? <p className="empty">Loading…</p> : null}
      {t.isError ? <p className="warn">{errOf(t.error)}</p> : null}
      {t.data ? (
        <>
          <Link href="/messages" className="msgback">← All conversations</Link>
          <h2>{t.data.athlete.name}</h2>
          <div className="thread">
            {t.data.messages.map((m) => (
              <div key={m.id} className={m.fromCoach ? 'bubble coach' : 'bubble member'}>
                <p>{m.body}</p>
                <span className="small">{m.author.name} · {when(m.createdAt)}</span>
              </div>
            ))}
          </div>
          {t.data.waiting && draft ? (
            <div className="draft" aria-label="Claude's draft">
              <p className="small"><b>Claude's draft</b> · only you see this. Check it, change what you'd say differently, then send.</p>
              {draft.noteForCoach ? <p className="small warn">Note for you: {draft.noteForCoach}</p> : null}
              <p className="draft-body">{draft.body}</p>
              <div className="bar">
                <button className="btn" type="button" onClick={() => setBody(draft.body)}>Put in my answer</button>
                <button className="btn ghost" type="button" disabled={draftAction.isPending} onClick={() => draftAction.mutate({ data: { athleteId, action: 'write' } })}>{draftAction.isPending ? 'Writing…' : 'Write again'}</button>
                <button className="btn ghost" type="button" disabled={draftAction.isPending} onClick={() => draftAction.mutate({ data: { athleteId, action: 'discard' } })}>Discard</button>
              </div>
            </div>
          ) : null}
          {t.data.waiting && !draft && t.data.draftsOn ? (
            <div className="bar">
              <span className="small">Claude is writing a draft answer…</span>
              <button className="btn ghost" type="button" disabled={draftAction.isPending} onClick={() => draftAction.mutate({ data: { athleteId, action: 'write' } })}>{draftAction.isPending ? 'Writing…' : 'Draft now'}</button>
            </div>
          ) : null}
          {draftAction.isError ? <p className="warn">{errOf(draftAction.error)}</p> : null}
          <form onSubmit={onSubmit} className="stack-form">
            <label htmlFor="answer" className="small">Your answer</label>
            <textarea id="answer" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder={`Answer ${t.data.athlete.name}`} />
            <div className="bar"><button className="btn" type="submit" disabled={reply.isPending || !body.trim()}>Send answer</button></div>
            {reply.isError ? <p className="warn">{errOf(reply.error)}</p> : null}
          </form>
        </>
      ) : null}
    </section>
  );
}

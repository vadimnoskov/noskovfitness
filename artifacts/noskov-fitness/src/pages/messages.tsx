import { useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachInbox, getGetCoachInboxQueryKey, useGetCoachThread, getGetCoachThreadQueryKey, useCoachReply } from '@workspace/api-client-react';

const errOf = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'Something went wrong. Try again.';
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Coach console: Ask Coach questions from the phone app. Members waiting for an answer come first; open one to read
 * the thread and answer. The answer shows in their Coach tab. (AI-drafted answers to approve come later.)
 */
export default function MessagesPage() {
  const who = new URLSearchParams(useSearch()).get('athlete');
  const inbox = useGetCoachInbox({ query: { queryKey: getGetCoachInboxQueryKey(), refetchInterval: 60_000 } });
  return (
    <div className="stack-form">
      <h1>Messages</h1>
      <p className="small">Questions members send from the Coach tab in the phone app. Your answer appears in their Coach tab.</p>
      <div className="msgs">
        <section className="panel" aria-label="Conversations">
          {inbox.isLoading ? <p className="empty">Loading…</p> : null}
          {inbox.isError ? <p className="warn">{errOf(inbox.error)}</p> : null}
          {inbox.data && !inbox.data.threads.length ? <p className="empty">No questions yet.</p> : null}
          <ul className="msglist">
            {inbox.data?.threads.map((t) => (
              <li key={t.athlete.id}>
                <Link href={`/messages?athlete=${encodeURIComponent(t.athlete.id)}`} aria-current={who === t.athlete.id ? 'page' : undefined}>
                  <b>{t.athlete.name}</b> {t.waiting ? <span className="badge">waiting</span> : <span className="small">answered</span>}
                  <span className="small clip">{t.last.fromCoach ? `${t.last.author.name}: ` : ''}{t.last.body}</span>
                  <span className="small">{when(t.last.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {who ? <Thread athleteId={who} /> : <section className="panel"><p className="empty">Choose a conversation.</p></section>}
      </div>
    </div>
  );
}

function Thread({ athleteId }: { athleteId: string }) {
  const qc = useQueryClient();
  const t = useGetCoachThread({ athleteId }, { query: { queryKey: getGetCoachThreadQueryKey({ athleteId }) } });
  const reply = useCoachReply({ mutation: { onSuccess: () => { void qc.invalidateQueries({ queryKey: getGetCoachThreadQueryKey({ athleteId }) }); void qc.invalidateQueries({ queryKey: getGetCoachInboxQueryKey() }); } } });
  const [body, setBody] = useState('');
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
          <h2>{t.data.athlete.name}</h2>
          <div className="thread">
            {t.data.messages.map((m) => (
              <div key={m.id} className={m.fromCoach ? 'bubble coach' : 'bubble member'}>
                <p>{m.body}</p>
                <span className="small">{m.author.name} · {when(m.createdAt)}</span>
              </div>
            ))}
          </div>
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

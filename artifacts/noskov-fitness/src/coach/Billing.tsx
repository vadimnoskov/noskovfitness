/** Membership in the console (decision 0034): someone's status and comp, and the price new members subscribe at. */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSetMemberComp, getGetCoachOverviewQueryKey, useGetCoachPrice, getGetCoachPriceQueryKey, useSetCoachPrice, type AppMembership, type CoachPrice } from '@workspace/api-client-react';
import { localToday } from '@/lib/session';

const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

export function MembershipCard({ athleteId, name, label }: { athleteId: string; name: string; label: string }) {
  const qc = useQueryClient();
  const comp = useSetMemberComp();
  const [note, setNote] = useState('');
  const [now, setNow] = useState<AppMembership | null>(null);
  const shown = now?.label ?? label;
  const comped = now ? now.state === 'comped' : label === 'On the house';
  const save = (on: boolean) => comp.mutate({ data: { athleteId, comped: on, note: on ? note : null } }, {
    onSuccess: (r) => { setNow(r); void qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) }); },
  });
  return (
    <div className="card">
      <h2>Membership</h2>
      <div><b>{shown}</b></div>
      {now?.detail ? <div className="note">{now.detail}</div> : null}
      {comped ? (
        <button className="b g sm" type="button" disabled={comp.isPending} onClick={() => save(false)}>Stop the comp</button>
      ) : (
        <form className="row" onSubmit={(e) => { e.preventDefault(); save(true); }}>
          <input className="in" style={{ flex: 1 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why (optional): Olga's friend, coaching client…" aria-label={`Comp note for ${name}`} maxLength={200} />
          <button className="b t sm" type="submit" disabled={comp.isPending}>Comp {name}</button>
        </form>
      )}
      <div className="note">Comped people train free; the family and coaches never pay.</div>
      {comp.isError ? <div className="warnbox">{errText(comp.error, 'Could not save.')}</div> : null}
    </div>
  );
}

export function PriceCard() {
  const qc = useQueryClient();
  const q = useGetCoachPrice({ query: { queryKey: getGetCoachPriceQueryKey() } });
  const set = useSetCoachPrice();
  const d = q.data as CoachPrice | undefined;
  if (!d) return null;
  return (
    <section className="card" id="st-price">
      <h2>Membership price</h2>
      {!d.billingEnabled ? <div className="warnbox">Stripe isn't connected yet (STRIPE_SECRET_KEY in Replit Secrets). Until then nobody can subscribe and nothing is locked.</div> : null}
      <div className="tabs" role="group" aria-label="Price for new members">
        <button type="button" aria-pressed={d.plan === 'founders'} disabled={set.isPending} onClick={() => set.mutate({ data: { plan: 'founders' } }, { onSuccess: (r) => qc.setQueryData(getGetCoachPriceQueryKey(), r) })}>Founding members, $19</button>
        <button type="button" aria-pressed={d.plan === 'standard'} disabled={set.isPending} onClick={() => set.mutate({ data: { plan: 'standard' } }, { onSuccess: (r) => qc.setQueryData(getGetCoachPriceQueryKey(), r) })}>Standard, $29</button>
      </div>
      <p className="note">New subscriptions use this price; people keep the price they signed up with. Free days come from the invite link (7 without one).
        {d.required ? ' Locked when free days are over: yes.' : ' Nobody is locked out yet (BILLING_REQUIRED is off): people see "Free days are over" and a Subscribe button.'}</p>
      {set.isError ? <div className="warnbox">{errText(set.error, 'Could not change the price.')}</div> : null}
    </section>
  );
}

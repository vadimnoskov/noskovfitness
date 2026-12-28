/**
 * Today, for people from the no-card group link (decision 0048): in the last two weeks of their free access, a card with
 * the way to keep going. It starts with the first reminder email and goes away once they add a card.
 */
import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { cardAction, useCardShown } from '@/lib/activity';
import { useAuth } from '@/lib/auth';
import { useLive } from '@/lib/live';
import { Button, Card, H2, P } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const SHOW_DAYS = 15;

export function KeepGoingCard() {
  const { me, refresh } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  const m = me?.membership;
  // An app left open would otherwise keep yesterday's membership, also past the last free day.
  const onOffer = !!m?.offerUntil;
  useLive(useCallback(() => (onOffer ? refresh() : undefined), [onOffer, refresh]));
  const show = !!m?.offerUntil && m.canSubscribe && (m.daysLeft ?? 99) <= SHOW_DAYS;
  useCardShown('keep going', show);
  if (!show || !m?.offerUntil) return null;
  const from = new Date(`${m.offerUntil}T12:00:00`).toLocaleDateString(locale, { month: 'long', day: 'numeric' });
  return (
    <Card tone="accent">
      <H2>{m.label}</H2>
      <P>{t('Want to keep training with us? Add a card now; the first charge is on {date}.', { date: from })}</P>
      <Button title={t('Add a card to keep going')} onPress={() => { cardAction('keep going', 'open'); router.push('/membership'); }} />
    </Card>
  );
}

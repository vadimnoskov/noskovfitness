import { Card, H1, P, Screen } from '@/components/ui';

/** Pods (small accountability groups, decision 0012) are built in Phase 1 step 7. */
export default function Pod() {
  return (
    <Screen>
      <H1>Pod</H1>
      <Card tone="teal">
        <P>Your pod is a small group that trains together: posts, comments, photos and 💪 cheers, plus Olga's weekly note.</P>
        <P mute>Coming soon in the family alpha.</P>
      </Card>
    </Screen>
  );
}

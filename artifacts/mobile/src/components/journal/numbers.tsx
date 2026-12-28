/** Macros, calories and fiber (decision 0069): under an entry, for the whole day, and the switches in Food settings. */
import { Modal, Pressable, Switch, Text, View } from 'react-native';
import type { AppJournal, JournalNumbers } from '@workspace/api-zod';
import { amount, shares } from '@/lib/food-numbers';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Button, Card, H2, P, Seg, Small } from '@/components/ui';

type MacrosIn = AppJournal['numbers']['macrosIn'];

/** Calories on a line of their own, then the three macros side by side, then fiber. */
export function Numbers({ n, macrosIn, day }: { n: JournalNumbers | null; macrosIn: MacrosIn; day?: boolean }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  if (!n) return null;
  const ink = day ? c.tealInk : c.ink, mute = day ? c.tealInk : c.mute, percent = macrosIn === 'percent' ? shares(n) : null;
  const grams = (r: NonNullable<JournalNumbers['fiber']>) => t('{n} g', { n: amount(r, locale) });
  const line = (value: string, label: string) => (
    <View accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: ink }}>{value}</Text><Text style={{ fontFamily: fonts.body, fontSize: 15, color: mute }}>{label}</Text>
    </View>
  );
  const macros = n.protein && n.carbs && n.fat ? ([[n.protein, t('protein')], [n.carbs, t('carbs')], [n.fat, t('fat')]] as const) : [];
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderColor: day ? c.teal : c.line, paddingTop: 12 }}>
      {n.kcal ? line(amount(n.kcal, locale), t('calories')) : null}
      {macros.length ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {macros.map(([r, label], i) => (
            <View key={label} accessible style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: ink }}>{percent ? `${percent[i]}%` : grams(r)}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: mute }}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {n.fiber ? line(grams(n.fiber), t('fiber')) : null}
    </View>
  );
}

/** The day's total. "So far" until they say that everything is in, because half a day would look like eating very little. */
export function DayNumbers({ data, today }: { data: AppJournal; today: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (!data.day) return null;
  const all = data.entries.some((e) => e.kind === 'wrap' && e.complete);
  return (
    <Card tone="teal">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <H2 style={{ flex: 1, color: c.tealInk }}>{today ? (all ? t('Today, all in') : t('Today so far')) : all ? t('The day, all in') : t('The day so far')}</H2>
        <Small style={{ color: c.tealInk }}>{t('Estimates')}</Small>
      </View>
      <Numbers n={data.day} macrosIn={data.numbers.macrosIn} day />
    </Card>
  );
}

type Pick = { macros?: boolean; calories?: boolean; fiber?: boolean; macrosIn?: MacrosIn };
export function NumbersCard({ data, onChange }: { data: AppJournal; onChange: (i: Pick) => void }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const n = data.numbers;
  const row = (key: 'macros' | 'calories' | 'fiber', label: string, note?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, minHeight: 48, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}>
      <View style={{ flex: 1 }}><P style={{ fontFamily: fonts.bold }}>{label}</P>{note ? <Small>{note}</Small> : null}</View>
      <Switch accessibilityLabel={label} value={n[key]} onValueChange={(on) => onChange({ [key]: on })} trackColor={{ true: c.teal, false: c.line }} />
    </View>
  );
  return (
    <Card>
      <H2>{t('Numbers')}</H2>
      <P>{t('Estimates under what you write. Never a target.')}</P>
      {n.canChoose ? (
        <>
          {/* In Russian the name of the switch already says it. */}
          {row('macros', t('Macros'), lang === 'ru' ? undefined : t('Protein, carbs and fat'))}
          {n.offerCalories ? row('calories', t('Calories')) : null}
          {row('fiber', t('Fiber'))}
        </>
      ) : <Small>{t('{coach} keeps this setting for you. Ask if you want it changed.', { coach: data.coachName })}</Small>}
      {n.macros ? (
        <>
          <Small>{t('Show macros in')}</Small>
          <Seg<MacrosIn> label={t('Show macros in')} value={n.macrosIn} options={[{ value: 'grams', label: t('Grams') }, { value: 'percent', label: t('Percent') }]} onChange={(macrosIn) => onChange({ macrosIn })} />
        </>
      ) : null}
    </Card>
  );
}

/** Once, when someone turns on their first number. */
export function GoodToKnow({ onClose }: { onClose: () => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel={t('Got it')} onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
        <View style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 36, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center' }} />
          <H2 style={{ fontSize: 22 }}>{t('Good to know')}</H2>
          <P>{t('These numbers are estimates. A label and a kitchen scale make them closer.')}</P>
          <P>{t("You don't need them to start. Writing down what you eat matters most.")}</P>
          <Button title={t('Got it')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

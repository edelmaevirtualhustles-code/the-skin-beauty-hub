import Check from 'lucide-react-native/icons/check';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, ChoiceList, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { assignAction, ensureWeeklyActions, ROLE_LABELS, setActionDone, type WeeklyAction } from '@/lib/growth';
import type { BusinessSummary } from '@/lib/onboarding';
import { colors, layout, radius, space } from '@/theme/theme';

type Role = BusinessSummary['role'];
const ASSIGN_OPTIONS: { value: Role | 'none'; label: string }[] = [
  { value: 'none', label: 'Nobody yet' },
  ...(Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] })),
];

/** This week's three actions, tickable by anyone in the team, assignable by the owner. */
export function WeeklyActions() {
  const { client, activeBusiness } = useAuth();
  const business = activeBusiness!;
  const isOwner = business.role === 'owner';
  const [actions, setActions] = useState<WeeklyAction[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    ensureWeeklyActions(client, business.id)
      .then((a) => {
        if (!live) return;
        setActions(a);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [client, business.id, attempt]);

  async function toggle(a: WeeklyAction) {
    setRowError(null);
    setActions((list) => list?.map((x) => (x.id === a.id ? { ...x, done: !a.done } : x)) ?? null);
    try {
      await setActionDone(client, a.id, !a.done);
    } catch {
      setActions((list) => list?.map((x) => (x.id === a.id ? { ...x, done: a.done } : x)) ?? null);
      setRowError('We could not update that action. Try again.');
    }
  }

  async function assign(a: WeeklyAction, value: Role | 'none') {
    const assignee = value === 'none' ? null : value;
    setRowError(null);
    try {
      await assignAction(client, a.id, assignee);
      setActions((list) => list?.map((x) => (x.id === a.id ? { ...x, assignee } : x)) ?? null);
      setAssigning(null);
    } catch {
      setRowError('We could not assign that action. Try again.');
    }
  }

  const doneCount = actions?.filter((a) => a.done).length ?? 0;
  return (
    <Card tone="white">
      <AppText variant="sectionHeading" tone="brand">This week’s 3 actions</AppText>
      {actions ? <AppText variant="supporting">{doneCount} of 3 done</AppText> : null}
      {failed ? (
        <View style={{ gap: space.sm }}>
          <Notice tone="error" message="We could not load this week’s actions." />
          <Button variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : null}
      {rowError ? <Notice tone="error" message={rowError} /> : null}
      {actions?.map((a) => (
        <View key={a.id} style={styles.item}>
          <Pressable
            role="checkbox"
            aria-checked={a.done}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: a.done }}
            accessibilityLabel={a.title}
            onPress={() => toggle(a)}
            style={styles.row}
          >
            <View style={[styles.box, a.done && styles.boxOn]}>{a.done ? <Check size={18} color={colors.text.onBrand} aria-hidden /> : null}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={a.done ? styles.doneText : undefined}>{a.title}</AppText>
              <AppText variant="supporting">{a.assignee ? `For: ${ROLE_LABELS[a.assignee]}` : 'Not assigned'}</AppText>
            </View>
          </Pressable>
          {isOwner ? (
            assigning === a.id ? (
              <View style={{ gap: space.sm }}>
                <ChoiceList
                  label={`Who does “${a.title}”?`}
                  value={a.assignee ?? 'none'}
                  onChange={(v) => assign(a, v)}
                  options={ASSIGN_OPTIONS}
                />
                <Button variant="tertiary" label="Cancel" onPress={() => setAssigning(null)} />
              </View>
            ) : (
              <Button variant="tertiary" label={`Assign: ${a.title}`} onPress={() => setAssigning(a.id)} />
            )
          ) : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center', minHeight: layout.minTouchTarget },
  box: {
    width: 28,
    height: 28,
    borderRadius: radius.control,
    borderWidth: 2,
    borderColor: colors.border.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.brand.primary, borderColor: colors.brand.primary },
  doneText: { textDecorationLine: 'line-through' },
});

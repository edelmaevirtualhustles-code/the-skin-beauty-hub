import CircleCheck from 'lucide-react-native/icons/circle-check';
import { View } from 'react-native';
import { AppText, Card } from '@/components/ui';
import { FOUNDERS_LINE, PRICE_LINE, PRICING_PROMISES, SETUP_FEE_LINE, START_NOW } from '@/lib/plans';
import { colors, space } from '@/theme/theme';

/** Simple pricing: the plans with their monthly equivalent, the three promises, and start-now. */
export function PricingPromise({ compact = false }: { compact?: boolean }) {
  return (
    <Card tone="white">
      <AppText variant="cardHeading">Simple pricing</AppText>
      {!compact ? (
        <View style={{ gap: space.xs }}>
          <AppText variant="label">{PRICE_LINE}</AppText>
          <AppText variant="supporting">{SETUP_FEE_LINE}</AppText>
        </View>
      ) : null}
      <View style={{ gap: space.sm }} role="list">
        {PRICING_PROMISES.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }} role="listitem">
            <CircleCheck size={20} color={colors.semantic.success} aria-hidden />
            <AppText style={{ flexShrink: 1 }}>{p}</AppText>
          </View>
        ))}
      </View>
      {!compact ? (
        <View style={{ gap: space.xs }}>
          <AppText variant="label">{START_NOW.title}</AppText>
          <AppText>{START_NOW.body}</AppText>
          <AppText variant="supporting">{FOUNDERS_LINE}</AppText>
        </View>
      ) : null}
    </Card>
  );
}

import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  fetchInvoices,
  fetchPurchases,
  formatMoney,
  type Invoice,
  invoiceTotals,
  isoDate,
  type Purchase,
  setPurchasePaid,
} from '@/lib/invoices';
import { useProfile } from '@/lib/useProfile';
import { colors, layout, radius, space } from '@/theme/theme';

type Tab = 'sales' | 'purchases';
type Data = { key: string; invoices: Invoice[]; purchases: Purchase[] | null; error: boolean };

const STATUS: Record<Invoice['status'], string> = { draft: 'Draft', sent: 'Unpaid', paid: 'Paid', void: 'Void' };

export default function Invoices() {
  const { client, activeBusiness } = useAuth();
  const { profile } = useProfile();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === 'purchases' ? 'purchases' : 'sales';
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const isOwner = activeBusiness?.role === 'owner';
  const canSell = isOwner || activeBusiness?.role === 'front_of_house';
  const key = `${activeBusiness?.id}:${attempt}`;

  useEffect(() => {
    if (!activeBusiness) return;
    let live = true;
    Promise.all([fetchInvoices(client, activeBusiness.id), isOwner ? fetchPurchases(client, activeBusiness.id) : Promise.resolve(null)])
      .then(([invoices, purchases]) => live && setData({ key, invoices, purchases, error: false }))
      .catch(() => live && setData({ key, invoices: [], purchases: null, error: true }));
    return () => {
      live = false;
    };
  }, [client, activeBusiness, isOwner, key]);

  const current = data?.key === key ? data : null;
  if (!activeBusiness || !current) return <Loading label="Loading invoices" />;
  const currency = profile?.currency ?? current.invoices[0]?.currency ?? 'USD';
  const m = (n: number) => formatMoney(n, currency);
  const month = isoDate(new Date()).slice(0, 7);
  const totalOf = (i: Invoice) => invoiceTotals(i.items, i.discount, i.tax_rate).total;
  const outstanding = current.invoices.filter((i) => i.status === 'sent').reduce((t, i) => t + totalOf(i), 0);
  const paidThisMonth = current.invoices.filter((i) => i.status === 'paid' && i.paid_on?.startsWith(month)).reduce((t, i) => t + totalOf(i), 0);
  const spentThisMonth = (current.purchases ?? []).filter((p) => p.purchase_date.startsWith(month)).reduce((t, p) => t + p.amount, 0);

  async function markPurchasePaid(p: Purchase) {
    setRowError(null);
    try {
      await setPurchasePaid(client, p.id);
      setAttempt((n) => n + 1);
    } catch {
      setRowError('We could not update that purchase. Try again.');
    }
  }

  return (
    <Screen title="Invoices and purchases" width="content">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Money</AppText>
        <AppText variant="pageHeading">Invoices and purchases</AppText>
      </View>

      {current.error ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your invoices. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : null}

      <View style={styles.stats}>
        <Stat label="Waiting to be paid" value={m(outstanding)} />
        <Stat label="Paid this month" value={m(paidThisMonth)} />
        {isOwner ? <Stat label="Spent this month" value={m(spentThisMonth)} /> : null}
      </View>

      {isOwner ? (
        <View style={styles.tabs} role="tablist" accessibilityLabel="Show">
          {(['sales', 'purchases'] as const).map((t) => (
            <Pressable
              key={t}
              role="tab"
              aria-selected={tab === t}
              accessibilityState={{ selected: tab === t }}
              onPress={() => router.setParams({ tab: t })}
              style={[styles.tab, tab === t && styles.tabOn]}
            >
              <AppText variant="label" tone={tab === t ? 'onBrand' : 'brand'}>
                {t === 'sales' ? 'Sales invoices' : 'Purchases'}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {tab === 'sales' || !isOwner ? (
        <View style={{ gap: space.md }}>
          {canSell ? (
            <Link href="/invoices/new" asChild>
              <Button label="New invoice" />
            </Link>
          ) : null}
          {current.invoices.length === 0 && !current.error ? (
            <Card tone="blush">
              <AppText variant="cardHeading">No invoices yet</AppText>
              <AppText>Create one when you sell a service or product. Your logo and font style are added for you.</AppText>
            </Card>
          ) : null}
          {current.invoices.map((inv) => (
            <Link key={inv.id} href={`/invoices/${inv.id}`} asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${inv.number}, ${inv.customer_name}, ${m(totalOf(inv))}, ${STATUS[inv.status]}`}
                style={styles.row}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="label">{inv.number} · {inv.customer_name}</AppText>
                  <AppText variant="supporting">Issued {inv.issue_date}{inv.due_date ? `, due ${inv.due_date}` : ''}</AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <AppText variant="label">{formatMoney(totalOf(inv), inv.currency)}</AppText>
                  <AppText variant="supporting" tone={inv.status === 'paid' ? 'success' : 'default'}>{STATUS[inv.status]}</AppText>
                </View>
              </Pressable>
            </Link>
          ))}
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          <Link href="/purchases/new" asChild>
            <Button label="Record a purchase" />
          </Link>
          {rowError ? <Notice tone="error" message={rowError} /> : null}
          {(current.purchases ?? []).length === 0 ? (
            <Card tone="blush">
              <AppText variant="cardHeading">No purchases yet</AppText>
              <AppText>Record stock, equipment and other costs to see what you spend each month.</AppText>
            </Card>
          ) : null}
          {(current.purchases ?? []).map((p) => (
            <View key={p.id} style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label">{p.supplier}</AppText>
                <AppText variant="supporting">
                  {p.category} · {p.purchase_date}{p.description ? ` · ${p.description}` : ''}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end', gap: space.xs }}>
                <AppText variant="label">{m(p.amount)}</AppText>
                {p.status === 'paid' ? (
                  <AppText variant="supporting" tone="success">Paid</AppText>
                ) : (
                  <Button variant="tertiary" label={`Mark ${p.supplier} paid`} onPress={() => markPurchasePaid(p)} />
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.stat}>
      <AppText variant="supporting">{label}</AppText>
      <AppText variant="sectionHeading" tone="brand">{value}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: { flex: 1, minWidth: 180 },
  tabs: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  tab: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.brand.primary,
    justifyContent: 'center',
  },
  tabOn: { backgroundColor: colors.brand.primary },
  row: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border.soft,
    backgroundColor: colors.surface.base,
    minHeight: layout.minTouchTarget,
  },
});

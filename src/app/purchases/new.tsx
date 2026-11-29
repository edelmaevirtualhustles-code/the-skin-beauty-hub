import { Link, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { createPurchase, isoDate, PURCHASE_CATEGORIES, type PurchaseDraft, validatePurchase } from '@/lib/invoices';
import { space } from '@/theme/theme';

export default function NewPurchase() {
  const { client, activeBusiness } = useAuth();
  const [d, setD] = useState<PurchaseDraft>({
    supplier: '',
    description: '',
    category: 'Stock',
    purchase_date: isoDate(new Date()),
    amount: '',
    status: 'paid',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  if (!activeBusiness) return <Loading />;
  const set = <K extends keyof PurchaseDraft>(k: K, v: PurchaseDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  async function save() {
    const e = validatePurchase(d);
    setErrors(e);
    setFailure(null);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await createPurchase(client, activeBusiness!.id, d);
      router.replace({ pathname: '/invoices', params: { tab: 'purchases' } });
    } catch {
      setFailure('We could not save this purchase. Check your connection and try again.');
      setSaving(false);
    }
  }

  return (
    <Screen title="Record a purchase" width="form">
      <Link href={{ pathname: '/invoices', params: { tab: 'purchases' } }} asChild>
        <Button variant="tertiary" label="Back to purchases" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Purchases</AppText>
        <AppText variant="pageHeading">Record a purchase</AppText>
        <AppText>Keep track of stock, equipment and other things you buy for the business.</AppText>
      </View>
      {activeBusiness.role !== 'owner' ? (
        <Notice tone="info" message="Only the business owner can record purchases." />
      ) : (
        <Card>
          <TextField label="Supplier" value={d.supplier} onChangeText={(v) => set('supplier', v)} error={errors.supplier} />
          <TextField label="What you bought (optional)" value={d.description} onChangeText={(v) => set('description', v)} />
          <ChoiceList label="Category" value={d.category} onChange={(v) => set('category', v)} options={PURCHASE_CATEGORIES.map((c) => ({ value: c, label: c }))} />
          <TextField label="Date" hint="YYYY-MM-DD" value={d.purchase_date} onChangeText={(v) => set('purchase_date', v)} error={errors.purchase_date} />
          <TextField label="Amount" value={d.amount} onChangeText={(v) => set('amount', v)} keyboardType="decimal-pad" error={errors.amount} />
          <ChoiceList
            label="Payment"
            value={d.status}
            onChange={(v) => set('status', v)}
            options={[
              { value: 'paid', label: 'Paid' },
              { value: 'unpaid', label: 'Still to pay' },
            ]}
          />
          {failure ? <Notice tone="error" message={failure} /> : null}
          <Button label="Save purchase" loading={saving} onPress={save} />
        </Card>
      )}
    </Screen>
  );
}

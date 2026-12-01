import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, ChoiceList, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  ACCENTS,
  draftLines,
  formatMoney,
  type InvoiceDraft,
  type InvoiceFont,
  validateInvoice,
} from '@/lib/invoices';
import type { BusinessProfile } from '@/lib/onboarding';
import { colors, FONT_STYLES, radius, space } from '@/theme/theme';
import { InvoiceDocument } from './InvoiceDocument';

type Props = {
  initial: InvoiceDraft;
  profile: BusinessProfile;
  number: string;
  /** Saves and resolves when done. Throws with a message on failure. */
  onSave: (draft: InvoiceDraft, status: 'draft' | 'sent') => Promise<void>;
  onCancel: () => void;
};

const FONT_CHOICES: { value: InvoiceFont; label: string; description: string }[] = [
  { value: 'business', label: 'Same as my business', description: 'Uses the font style from Brand settings' },
  ...FONT_STYLES,
];

export function InvoiceForm({ initial, profile, number, onSave, onCancel }: Props) {
  const { activeBusiness } = useAuth();
  const [d, setD] = useState<InvoiceDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<'draft' | 'sent' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const set = <K extends keyof InvoiceDraft>(k: K, v: InvoiceDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const setLine = (i: number, patch: Partial<InvoiceDraft['items'][number]>) =>
    setD((p) => ({ ...p, items: p.items.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const addLine = (line?: InvoiceDraft['items'][number]) =>
    setD((p) => {
      const first = p.items[0];
      const blank = p.items.length === 1 && !!first && !first.description && !first.unit_price;
      const next = line ?? { description: '', quantity: '1', unit_price: '', kind: 'service' as const };
      return { ...p, items: blank && line ? [next] : [...p.items, next] };
    });
  const removeLine = (i: number) => setD((p) => ({ ...p, items: p.items.length > 1 ? p.items.filter((_, j) => j !== i) : p.items }));

  async function save(status: 'draft' | 'sent') {
    const e = validateInvoice(d);
    setErrors(e);
    setFailure(null);
    if (Object.keys(e).length) return;
    setSaving(status);
    try {
      await onSave(d, status);
    } catch (err) {
      setFailure(err instanceof Error && err.message ? err.message : 'We could not save this invoice. Try again.');
    } finally {
      setSaving(null);
    }
  }

  const preview = {
    number,
    customer_name: d.customer_name,
    customer_email: d.customer_email || null,
    issue_date: d.issue_date,
    due_date: d.due_date || null,
    status: 'draft' as const,
    paid_on: null,
    payment_method: null,
    discount: Number(d.discount) || 0,
    notes: d.notes || null,
    accent: d.accent,
    font_style: d.font_style,
    currency: profile.currency,
    tax_name: profile.tax_name,
    tax_rate: profile.tax_rate,
    items: draftLines(d),
  };

  return (
    <View style={{ gap: space.xl }}>
      <Card>
        <AppText variant="sectionHeading" tone="brand">Customer</AppText>
        <TextField label="Customer name" value={d.customer_name} onChangeText={(v) => set('customer_name', v)} error={errors.customer_name} autoComplete="off" />
        <TextField
          label="Customer email (optional)"
          value={d.customer_email}
          onChangeText={(v) => set('customer_email', v)}
          error={errors.customer_email}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextField label="Issue date" hint="YYYY-MM-DD" value={d.issue_date} onChangeText={(v) => set('issue_date', v)} error={errors.issue_date} />
          </View>
          <View style={styles.col}>
            <TextField label="Due date (optional)" hint="YYYY-MM-DD" value={d.due_date} onChangeText={(v) => set('due_date', v)} error={errors.due_date} />
          </View>
        </View>
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">What you sold</AppText>
        <AppText variant="supporting">Prices include {profile.tax_name}{profile.tax_rate ? ` at ${profile.tax_rate}%` : ''}.</AppText>
        {profile.services.length ? (
          <View style={{ gap: space.sm }}>
            <AppText variant="label">Quick add from your services</AppText>
            <View style={styles.chips}>
              {profile.services.map((s, i) => (
                <Button
                  key={`${s.name}-${i}`}
                  variant="secondary"
                  label={`${s.name} (${formatMoney(s.price, profile.currency)})`}
                  onPress={() => addLine({ description: s.name, quantity: '1', unit_price: String(s.price), kind: 'service' })}
                />
              ))}
            </View>
          </View>
        ) : null}
        {errors.items ? <Notice tone="error" message={errors.items} /> : null}
        {d.items.map((l, i) => (
          <View key={i} style={styles.line} accessibilityLabel={`Line ${i + 1}`} role="group">
            <TextField label={`Line ${i + 1} description`} value={l.description} onChangeText={(v) => setLine(i, { description: v })} error={errors[`line.${i}.description`]} />
            <View style={styles.twoCol}>
              <View style={styles.col}>
                <TextField label="Quantity" value={l.quantity} onChangeText={(v) => setLine(i, { quantity: v })} keyboardType="decimal-pad" error={errors[`line.${i}.quantity`]} />
              </View>
              <View style={styles.col}>
                <TextField label="Price each" value={l.unit_price} onChangeText={(v) => setLine(i, { unit_price: v })} keyboardType="decimal-pad" error={errors[`line.${i}.unit_price`]} />
              </View>
            </View>
            <ChoiceList
              label={`Line ${i + 1} type`}
              value={l.kind}
              onChange={(kind) => setLine(i, { kind })}
              options={[
                { value: 'service', label: 'Service' },
                { value: 'product', label: 'Product' },
              ]}
            />
            {d.items.length > 1 ? <Button variant="tertiary" label={`Remove line ${i + 1}`} onPress={() => removeLine(i)} /> : null}
          </View>
        ))}
        <Button variant="secondary" label="Add a line" onPress={() => addLine()} />
        <TextField label="Discount (optional)" hint={`Amount off, in ${profile.currency}`} value={d.discount} onChangeText={(v) => set('discount', v)} keyboardType="decimal-pad" error={errors.discount} />
        <TextField label="Notes (optional)" value={d.notes} onChangeText={(v) => set('notes', v)} multiline />
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Look</AppText>
        <ChoiceList label="Accent colour" value={d.accent} onChange={(v) => set('accent', v)} options={ACCENTS.map((a) => ({ value: a.value, label: a.label }))} />
        <ChoiceList label="Font style" value={d.font_style} onChange={(v) => set('font_style', v)} options={FONT_CHOICES} />
      </Card>

      <View style={{ gap: space.md }}>
        <AppText variant="sectionHeading" tone="brand">Preview</AppText>
        <View style={styles.previewWrap}>
          <InvoiceDocument
            invoice={preview}
            business={{
              name: activeBusiness?.name ?? '',
              logo_path: activeBusiness?.logo_path ?? null,
              font_style: activeBusiness?.font_style ?? 'elegant',
              address: profile.address,
              business_number: profile.business_number,
            }}
          />
        </View>
      </View>

      {failure ? <Notice tone="error" message={failure} /> : null}
      <View style={styles.actions}>
        <Button label="Save and mark as sent" loading={saving === 'sent'} disabled={saving !== null} onPress={() => save('sent')} />
        <Button variant="secondary" label="Save as draft" loading={saving === 'draft'} disabled={saving !== null} onPress={() => save('draft')} />
        <Button variant="tertiary" label="Cancel" disabled={saving !== null} onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  twoCol: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
  col: { flex: 1, minWidth: 140 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  line: { gap: space.md, padding: space.lg, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border.soft },
  previewWrap: { backgroundColor: colors.surface.blush, padding: space.lg, borderRadius: radius.card },
  actions: { gap: space.md },
});

import { StyleSheet, View } from 'react-native';
import { BusinessLogo } from '@/components/BusinessLogo';
import { AppText } from '@/components/ui';
import { formatMoney, type InvoiceFont, type InvoiceLine, type InvoiceStatus, invoiceTotals } from '@/lib/invoices';
import { FontStyleProvider } from '@/theme/FontStyle';
import { colors, type FontStyle, radius, space } from '@/theme/theme';

export type InvoiceDocumentData = {
  number: string;
  customer_name: string;
  customer_email: string | null;
  issue_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  paid_on: string | null;
  payment_method: string | null;
  discount: number;
  notes: string | null;
  accent: string;
  font_style: InvoiceFont;
  currency: string;
  tax_name: string;
  tax_rate: number;
  items: InvoiceLine[];
};

export type InvoiceBusiness = {
  name: string;
  logo_path: string | null;
  font_style: FontStyle;
  address: string | null;
  business_number: string | null;
};

const STATUS_LABEL: Record<InvoiceStatus, string> = { draft: 'Draft', sent: 'Unpaid', paid: 'Paid', void: 'Void' };

/** The invoice as the customer sees it: logo, brand colour and font, lines, tax and payment status. */
export function InvoiceDocument({ invoice, business }: { invoice: InvoiceDocumentData; business: InvoiceBusiness }) {
  const style: FontStyle = invoice.font_style === 'business' ? business.font_style : invoice.font_style;
  const t = invoiceTotals(invoice.items, invoice.discount, invoice.tax_rate);
  const m = (n: number) => formatMoney(n, invoice.currency);
  const accent = invoice.accent;
  return (
    <FontStyleProvider value={style}>
      <View style={[styles.doc, { borderTopColor: accent }]} accessibilityLabel={`Invoice ${invoice.number}`}>
        <View style={styles.header}>
          <View style={{ gap: space.sm, flexShrink: 1 }}>
            <BusinessLogo name={business.name} path={business.logo_path} accent={accent} size={48} />
            <AppText variant="cardHeading">{business.name}</AppText>
            {business.address ? <AppText variant="supporting">{business.address}</AppText> : null}
            {business.business_number ? <AppText variant="supporting">{business.business_number}</AppText> : null}
          </View>
          <View style={{ alignItems: 'flex-end', gap: space.xs }}>
            <AppText variant="sectionHeading" style={{ color: accent }}>
              {invoice.tax_rate > 0 ? 'Tax invoice' : 'Invoice'}
            </AppText>
            <AppText variant="label">{invoice.number}</AppText>
            <View
              style={[styles.badge, invoice.status === 'paid' ? styles.badgePaid : styles.badgeOpen]}
              accessibilityLabel={`Status: ${STATUS_LABEL[invoice.status]}`}
            >
              <AppText variant="supporting" tone={invoice.status === 'paid' ? 'success' : 'default'}>
                {STATUS_LABEL[invoice.status]}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.meta}>
          <View style={{ gap: space.xs, flexShrink: 1 }}>
            <AppText variant="overline" style={{ color: accent }}>Bill to</AppText>
            <AppText>{invoice.customer_name || 'Customer name'}</AppText>
            {invoice.customer_email ? <AppText variant="supporting">{invoice.customer_email}</AppText> : null}
          </View>
          <View style={{ gap: space.xs, alignItems: 'flex-end' }}>
            <AppText variant="supporting">Issued {invoice.issue_date}</AppText>
            {invoice.due_date ? <AppText variant="supporting">Due {invoice.due_date}</AppText> : null}
          </View>
        </View>

        <View role="table" accessibilityLabel="Invoice lines">
          <View style={[styles.row, styles.headRow, { borderBottomColor: accent }]} role="row">
            <AppText variant="label" style={styles.desc} role="columnheader">Item</AppText>
            <AppText variant="label" style={styles.qty} role="columnheader">Qty</AppText>
            <AppText variant="label" style={styles.amt} role="columnheader">Amount</AppText>
          </View>
          {invoice.items.map((l, i) => (
            <View key={i} style={styles.row} role="row">
              <View style={styles.desc} role="cell">
                <AppText>{l.description}</AppText>
                <AppText variant="supporting">
                  {l.kind === 'product' ? 'Product' : 'Service'} · {m(l.unit_price)} each
                </AppText>
              </View>
              <AppText style={styles.qty} role="cell">{l.quantity}</AppText>
              <AppText style={styles.amt} role="cell">{m(l.quantity * l.unit_price)}</AppText>
            </View>
          ))}
        </View>

        <View style={styles.totals}>
          <TotalRow label="Subtotal" value={m(t.subtotal)} />
          {t.discount ? <TotalRow label="Discount" value={`-${m(t.discount)}`} /> : null}
          {invoice.tax_rate > 0 ? <TotalRow label={`${invoice.tax_name} included (${invoice.tax_rate}%)`} value={m(t.tax)} /> : null}
          <View style={[styles.totalLine, { borderTopColor: accent }]}>
            <AppText variant="cardHeading">Total</AppText>
            <AppText variant="cardHeading" style={{ color: accent }}>{m(t.total)}</AppText>
          </View>
          {invoice.status === 'paid' ? (
            <AppText variant="supporting" tone="success">
              Paid {invoice.paid_on ?? ''}{invoice.payment_method ? ` by ${invoice.payment_method}` : ''}
            </AppText>
          ) : null}
        </View>

        {invoice.notes ? <AppText variant="supporting">{invoice.notes}</AppText> : null}
      </View>
    </FontStyleProvider>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalRow}>
      <AppText variant="supporting">{label}</AppText>
      <AppText variant="supporting">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  doc: {
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.soft,
    borderTopWidth: 6,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.xl,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, flexWrap: 'wrap' },
  badge: { borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 2, borderWidth: 1 },
  badgePaid: { borderColor: colors.semantic.success },
  badgeOpen: { borderColor: colors.border.input },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border.soft },
  headRow: { borderBottomWidth: 2 },
  desc: { flex: 1 },
  qty: { width: 40, textAlign: 'right' },
  amt: { width: 96, textAlign: 'right' },
  totals: { alignSelf: 'flex-end', minWidth: 240, gap: space.xs },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  totalLine: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 2, paddingTop: space.sm, marginTop: space.xs },
});

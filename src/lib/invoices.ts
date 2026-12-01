import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePrice } from './validation';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'void';
export type InvoiceFont = 'business' | 'elegant' | 'modern';

export type InvoiceLine = { description: string; quantity: number; unit_price: number; kind: 'service' | 'product' };

export type Invoice = {
  id: string;
  business_id: string;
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

export const ACCENTS = [
  { value: '#650D28', label: 'Signature Burgundy' },
  { value: '#400919', label: 'Deep Burgundy' },
  { value: '#000000', label: 'Black' },
  { value: '#1E7B4A', label: 'Green' },
] as const;

export const PAYMENT_METHODS = ['Card', 'Cash', 'Bank transfer', 'Gift card'] as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Totals for an invoice. Prices are tax-inclusive (normal for beauty
 * businesses in AU, NZ, UK and the EU), so the tax line shows the tax
 * portion of the total rather than adding to it.
 */
export function invoiceTotals(lines: Pick<InvoiceLine, 'quantity' | 'unit_price'>[], discount: number, taxRate: number) {
  const subtotal = round2(lines.reduce((t, l) => t + l.quantity * l.unit_price, 0));
  const appliedDiscount = round2(Math.min(Math.max(discount, 0), subtotal));
  const total = round2(subtotal - appliedDiscount);
  const tax = taxRate > 0 ? round2(total - total / (1 + taxRate / 100)) : 0;
  return { subtotal, discount: appliedDiscount, tax, total };
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Editable form state; numbers stay as typed text until saved. */
export type InvoiceDraft = {
  customer_name: string;
  customer_email: string;
  issue_date: string;
  due_date: string;
  discount: string;
  notes: string;
  accent: string;
  font_style: InvoiceFont;
  items: { description: string; quantity: string; unit_price: string; kind: 'service' | 'product' }[];
};

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function emptyInvoiceDraft(today = new Date()): InvoiceDraft {
  const due = new Date(today);
  due.setDate(due.getDate() + 14);
  return {
    customer_name: '',
    customer_email: '',
    issue_date: isoDate(today),
    due_date: isoDate(due),
    discount: '0',
    notes: 'Thank you for your business.',
    accent: '#650D28',
    font_style: 'business',
    items: [{ description: '', quantity: '1', unit_price: '', kind: 'service' }],
  };
}

export function draftFromInvoice(inv: Invoice): InvoiceDraft {
  return {
    customer_name: inv.customer_name,
    customer_email: inv.customer_email ?? '',
    issue_date: inv.issue_date,
    due_date: inv.due_date ?? '',
    discount: String(inv.discount),
    notes: inv.notes ?? '',
    accent: inv.accent,
    font_style: inv.font_style,
    items: inv.items.map((l) => ({ description: l.description, quantity: String(l.quantity), unit_price: String(l.unit_price), kind: l.kind })),
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Plain-language validation. Keys are field names, or line.<i>.<field>. */
export function validateInvoice(d: InvoiceDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.customer_name.trim()) e.customer_name = 'Add who this invoice is for.';
  if (d.customer_email.trim() && !EMAIL.test(d.customer_email.trim())) e.customer_email = 'Enter an email like name@example.com, or leave it blank.';
  if (!DATE.test(d.issue_date)) e.issue_date = 'Enter the date as YYYY-MM-DD.';
  if (d.due_date && !DATE.test(d.due_date)) e.due_date = 'Enter the date as YYYY-MM-DD.';
  else if (d.due_date && DATE.test(d.issue_date) && d.due_date < d.issue_date) e.due_date = 'The due date can’t be before the issue date.';
  if (d.discount.trim() && parsePrice(d.discount) === null) e.discount = 'Enter the discount as a number, like 20.';
  const used = d.items.filter((l) => l.description.trim() || l.unit_price.trim());
  if (used.length === 0) e.items = 'Add at least one line.';
  d.items.forEach((l, i) => {
    if (!l.description.trim() && !l.unit_price.trim()) return;
    if (!l.description.trim()) e[`line.${i}.description`] = 'Add a description.';
    const q = Number(l.quantity);
    if (!Number.isFinite(q) || q <= 0) e[`line.${i}.quantity`] = 'Enter a quantity above 0.';
    if (parsePrice(l.unit_price) === null) e[`line.${i}.unit_price`] = 'Enter a price, like 120.';
  });
  return e;
}

export function draftLines(d: InvoiceDraft): InvoiceLine[] {
  return d.items
    .filter((l) => l.description.trim() || l.unit_price.trim())
    .map((l) => ({
      description: l.description.trim(),
      quantity: Number(l.quantity) || 0,
      unit_price: parsePrice(l.unit_price) ?? 0,
      kind: l.kind,
    }));
}

export async function saveInvoice(
  client: SupabaseClient,
  businessId: string,
  invoiceId: string | null,
  d: InvoiceDraft,
  status: Exclude<InvoiceStatus, 'void'>,
): Promise<string> {
  const { data, error } = await client.rpc('save_invoice', {
    p_business_id: businessId,
    p_invoice_id: invoiceId,
    p_invoice: {
      customer_name: d.customer_name.trim(),
      customer_email: d.customer_email.trim(),
      issue_date: d.issue_date,
      due_date: d.due_date || null,
      status,
      discount: parsePrice(d.discount) ?? 0,
      notes: d.notes.trim(),
      accent: d.accent,
      font_style: d.font_style,
    },
    p_items: draftLines(d),
  });
  if (error) throw error;
  return data as string;
}

type InvoiceRow = Omit<Invoice, 'items' | 'discount' | 'tax_rate'> & {
  discount: string | number;
  tax_rate: string | number;
  invoice_items?: { description: string; quantity: string | number; unit_price: string | number; kind: InvoiceLine['kind']; position: number }[];
};

function toInvoice(r: InvoiceRow): Invoice {
  const { invoice_items, ...rest } = r;
  return {
    ...rest,
    discount: Number(r.discount),
    tax_rate: Number(r.tax_rate),
    items: (invoice_items ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ description: l.description, quantity: Number(l.quantity), unit_price: Number(l.unit_price), kind: l.kind })),
  };
}

const INVOICE_COLUMNS =
  'id, business_id, number, customer_name, customer_email, issue_date, due_date, status, paid_on, payment_method, discount, notes, accent, font_style, currency, tax_name, tax_rate, invoice_items ( description, quantity, unit_price, kind, position )';

export async function fetchInvoices(client: SupabaseClient, businessId: string): Promise<Invoice[]> {
  const { data, error } = await client
    .from('invoices')
    .select(INVOICE_COLUMNS)
    .eq('business_id', businessId)
    .order('issue_date', { ascending: false })
    .order('number', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as InvoiceRow[]).map(toInvoice);
}

export async function fetchInvoice(client: SupabaseClient, id: string): Promise<Invoice | null> {
  const { data, error } = await client.from('invoices').select(INVOICE_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toInvoice(data as unknown as InvoiceRow) : null;
}

export async function setInvoicePaid(client: SupabaseClient, id: string, paid: boolean, method: string | null, today = new Date()) {
  const patch = paid
    ? { status: 'paid' as const, paid_on: isoDate(today), payment_method: method }
    : { status: 'sent' as const, paid_on: null, payment_method: null };
  const { error } = await client.from('invoices').update(patch).eq('id', id);
  if (error) throw error;
}

/** Plain-text version for sharing by message or email. */
export function invoiceText(inv: Invoice, businessName: string): string {
  const t = invoiceTotals(inv.items, inv.discount, inv.tax_rate);
  const m = (n: number) => formatMoney(n, inv.currency);
  return [
    businessName,
    `Tax invoice ${inv.number}`,
    `Bill to: ${inv.customer_name}`,
    `Issued ${inv.issue_date}${inv.due_date ? `, due ${inv.due_date}` : ''}`,
    '',
    ...inv.items.map((l) => `${l.description} x${l.quantity}  ${m(l.quantity * l.unit_price)}`),
    '',
    ...(t.discount ? [`Discount: -${m(t.discount)}`] : []),
    ...(inv.tax_rate ? [`${inv.tax_name} included: ${m(t.tax)}`] : []),
    `Total: ${m(t.total)}`,
    ...(inv.status === 'paid' ? [`Paid ${inv.paid_on ?? ''}${inv.payment_method ? ` by ${inv.payment_method}` : ''}`] : []),
    ...(inv.notes ? ['', inv.notes] : []),
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Purchases
// ---------------------------------------------------------------------------
export const PURCHASE_CATEGORIES = ['Stock', 'Equipment', 'Marketing', 'Rent and utilities', 'Other'] as const;
export type PurchaseCategory = (typeof PURCHASE_CATEGORIES)[number];

export type Purchase = {
  id: string;
  supplier: string;
  description: string | null;
  category: PurchaseCategory;
  purchase_date: string;
  amount: number;
  status: 'paid' | 'unpaid';
};

export type PurchaseDraft = {
  supplier: string;
  description: string;
  category: PurchaseCategory;
  purchase_date: string;
  amount: string;
  status: 'paid' | 'unpaid';
};

export function validatePurchase(d: PurchaseDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.supplier.trim()) e.supplier = 'Add the supplier’s name.';
  const amount = parsePrice(d.amount);
  if (amount === null || amount <= 0) e.amount = 'Enter the amount, like 120.';
  if (!DATE.test(d.purchase_date)) e.purchase_date = 'Enter the date as YYYY-MM-DD.';
  return e;
}

export async function fetchPurchases(client: SupabaseClient, businessId: string): Promise<Purchase[]> {
  const { data, error } = await client
    .from('purchases')
    .select('id, supplier, description, category, purchase_date, amount, status')
    .eq('business_id', businessId)
    .order('purchase_date', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as (Omit<Purchase, 'amount'> & { amount: string | number })[]).map((p) => ({ ...p, amount: Number(p.amount) }));
}

export async function createPurchase(client: SupabaseClient, businessId: string, d: PurchaseDraft): Promise<void> {
  const { error } = await client.from('purchases').insert({
    business_id: businessId,
    supplier: d.supplier.trim(),
    description: d.description.trim() || null,
    category: d.category,
    purchase_date: d.purchase_date,
    amount: parsePrice(d.amount),
    status: d.status,
  });
  if (error) throw error;
}

export async function setPurchasePaid(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('purchases').update({ status: 'paid' }).eq('id', id);
  if (error) throw error;
}

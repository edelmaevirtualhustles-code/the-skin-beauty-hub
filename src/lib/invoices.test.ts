import { draftLines, emptyInvoiceDraft, invoiceText, invoiceTotals, validateInvoice, validatePurchase, type Invoice } from './invoices';

describe('invoice totals', () => {
  test('tax-inclusive totals with GST at 10%', () => {
    const t = invoiceTotals([{ quantity: 1, unit_price: 149 }, { quantity: 2, unit_price: 68 }], 0, 10);
    expect(t).toEqual({ subtotal: 285, discount: 0, tax: 25.91, total: 285 });
  });
  test('discount comes off before tax is worked out, and never below zero', () => {
    expect(invoiceTotals([{ quantity: 5, unit_price: 85 }], 25, 10)).toEqual({ subtotal: 425, discount: 25, tax: 36.36, total: 400 });
    expect(invoiceTotals([{ quantity: 1, unit_price: 50 }], 80, 0)).toEqual({ subtotal: 50, discount: 50, tax: 0, total: 0 });
  });
  test('UK VAT at 20%', () => {
    expect(invoiceTotals([{ quantity: 1, unit_price: 120 }], 0, 20).tax).toBe(20);
  });
});

describe('invoice validation', () => {
  test('a blank invoice explains what is missing', () => {
    const e = validateInvoice(emptyInvoiceDraft(new Date(2026, 10, 29)));
    expect(e).toMatchObject({ customer_name: expect.any(String), items: expect.any(String) });
  });
  test('catches half-filled lines, bad email and a due date before the issue date', () => {
    const d = {
      ...emptyInvoiceDraft(new Date(2026, 10, 29)),
      customer_name: 'Amelia',
      customer_email: 'amelia',
      due_date: '2026-11-01',
      items: [
        { description: 'Facial', quantity: '0', unit_price: '149', kind: 'service' as const },
        { description: '', quantity: '1', unit_price: '20', kind: 'product' as const },
      ],
    };
    expect(validateInvoice(d)).toEqual({
      customer_email: expect.any(String),
      due_date: 'The due date can’t be before the issue date.',
      'line.0.quantity': expect.any(String),
      'line.1.description': expect.any(String),
    });
  });
  test('a complete invoice passes and blank lines are dropped', () => {
    const d = {
      ...emptyInvoiceDraft(new Date(2026, 10, 29)),
      customer_name: 'Amelia',
      items: [
        { description: 'Facial', quantity: '1', unit_price: '$149', kind: 'service' as const },
        { description: '', quantity: '1', unit_price: '', kind: 'service' as const },
      ],
    };
    expect(validateInvoice(d)).toEqual({});
    expect(draftLines(d)).toEqual([{ description: 'Facial', quantity: 1, unit_price: 149, kind: 'service' }]);
  });
  test('new invoices are due in 14 days', () => {
    const d = emptyInvoiceDraft(new Date(2026, 10, 29));
    expect(d.issue_date).toBe('2026-11-29');
    expect(d.due_date).toBe('2026-12-13');
  });
});

test('purchase validation', () => {
  expect(validatePurchase({ supplier: '', description: '', category: 'Stock', purchase_date: '2026-11-29', amount: '0', status: 'paid' })).toEqual({
    supplier: expect.any(String),
    amount: expect.any(String),
  });
  expect(validatePurchase({ supplier: 'Dermal Supply', description: '', category: 'Stock', purchase_date: '2026-11-29', amount: '816', status: 'paid' })).toEqual({});
});

test('invoice text for sharing', () => {
  const inv: Invoice = {
    id: '1', business_id: 'b', number: 'INV-0001', customer_name: 'Amelia Hart', customer_email: null, issue_date: '2026-11-20', due_date: '2026-12-04',
    status: 'paid', paid_on: '2026-11-21', payment_method: 'Card', discount: 0, notes: 'Thank you.', accent: '#650D28', font_style: 'business',
    currency: 'AUD', tax_name: 'GST', tax_rate: 10, items: [{ description: 'Facial', quantity: 1, unit_price: 110, kind: 'service' }],
  };
  const text = invoiceText(inv, 'Glow Studio');
  expect(text).toContain('Tax invoice INV-0001');
  expect(text).toContain('GST included');
  expect(text).toContain('Paid 2026-11-21 by Card');
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import InvoiceView from '@/app/invoices/[id]/index';
import NewInvoice from '@/app/invoices/new';
import Settings from '@/app/settings';

const mockReplace = jest.fn();
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual('react');
  return {
    router: { replace: (...a: unknown[]) => mockReplace(...a), setParams: jest.fn() },
    Link: ({ children, href }: { children: ReactElement; href: unknown }) =>
      cloneElement(children, { onPress: () => mockReplace({ link: href }) }),
    useLocalSearchParams: () => mockParams,
  };
});
let mockParams: Record<string, string> = {};
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View };
});
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const profile = {
  business_id: 'b1',
  currency: 'AUD',
  services: [{ name: 'Glow facial', price: 120 }],
  booking_link: null,
  brand_voice: ['Warm'],
  sample_post: null,
  font_style: 'elegant',
  logo_path: null,
  address: '1 Rose St',
  business_number: 'ABN 1',
  tax_name: 'GST',
  tax_rate: '10',
};
const invoiceRow = {
  id: 'inv1',
  business_id: 'b1',
  number: 'INV-0001',
  customer_name: 'Mia',
  customer_email: null,
  issue_date: '2026-11-29',
  due_date: '2026-12-13',
  status: 'sent',
  paid_on: null,
  payment_method: null,
  discount: '0',
  notes: null,
  accent: '#650D28',
  font_style: 'business',
  currency: 'AUD',
  tax_name: 'GST',
  tax_rate: '10',
  invoice_items: [{ description: 'Glow facial', quantity: 1, unit_price: '120', kind: 'service', position: 0 }],
};

const mockUpdates: { table: string; patch: unknown }[] = [];
const mockRpc = jest.fn();
/** A tiny chainable stand-in for the Supabase query builder. */
function mockFrom(table: string) {
  let result: unknown = { data: null, error: null };
  if (table === 'business_profile') result = { data: profile, error: null };
  if (table === 'invoices') result = { data: invoiceRow, error: null };
  const chain: Record<string, unknown> = {};
  for (const fn of ['select', 'eq', 'order']) chain[fn] = () => chain;
  chain.update = (patch: unknown) => {
    mockUpdates.push({ table, patch });
    result = { data: null, error: null };
    return chain;
  };
  chain.maybeSingle = () => Promise.resolve(result);
  chain.single = () => Promise.resolve(result);
  chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej);
  return chain;
}
const mockClient = {
  from: mockFrom,
  rpc: mockRpc,
  storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: { message: 'none' } }) }) },
};
const mockRefresh = jest.fn();
// Stable object, like the real provider, so effects do not refire every render.
let mockAuthValue: Record<string, unknown> = {};
function setRole(role: string) {
  mockAuthValue = {
    client: mockClient,
    activeBusiness: { id: 'b1', name: 'Glow Studio', role, font_style: 'elegant', logo_path: null },
    refreshBusinesses: mockRefresh,
  };
}
jest.mock('@/lib/auth', () => ({ useAuth: () => mockAuthValue }));

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdates.length = 0;
  mockParams = {};
  setRole('owner');
});

describe('New invoice', () => {
  test('checks the form, then saves through save_invoice and opens the invoice', async () => {
    mockRpc.mockResolvedValue({ data: 'new-id', error: null });
    await render(<NewInvoice />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Save and mark as sent' }));
    expect(screen.getByText('Add who this invoice is for.')).toBeOnTheScreen();
    expect(mockRpc).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Customer name'), 'Mia');
    await fireEvent.press(screen.getByRole('button', { name: /Glow facial/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save and mark as sent' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/invoices/new-id'));
    expect(mockRpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_business_id: 'b1',
        p_invoice_id: null,
        p_invoice: expect.objectContaining({ customer_name: 'Mia', status: 'sent', accent: '#650D28' }),
        p_items: [{ description: 'Glow facial', quantity: 1, unit_price: 120, kind: 'service' }],
      }),
    );
  });

  test('a VA cannot create invoices', async () => {
    setRole('va');
    await render(<NewInvoice />);
    expect(await screen.findByText(/Only the owner and front of house/)).toBeOnTheScreen();
  });
});

describe('Invoice view', () => {
  test('shows tax, records a payment with its method', async () => {
    mockParams = { id: 'inv1' };
    await render(<InvoiceView />);
    expect(await screen.findByText('GST included (10%)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Record payment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm paid by Cash' }));
    await waitFor(() => expect(screen.getByText('INV-0001 is marked paid by Cash.')).toBeOnTheScreen());
    expect(mockUpdates).toContainEqual({
      table: 'invoices',
      patch: expect.objectContaining({ status: 'paid', payment_method: 'Cash' }),
    });
  });
});

describe('Brand settings', () => {
  test('owner changes font style and tax, then saves', async () => {
    await render(<Settings />);
    await fireEvent.press(await screen.findByRole('radio', { name: /Modern/ }));
    await fireEvent.changeText(screen.getByLabelText('Tax rate (%)'), '150');
    await fireEvent.press(screen.getByRole('button', { name: 'Save brand settings' }));
    expect(screen.getByText('Enter a rate from 0 to 100, like 10.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Tax rate (%)'), '15');
    await fireEvent.press(screen.getByRole('button', { name: 'Save brand settings' }));
    expect(await screen.findByText('Your brand settings are saved.')).toBeOnTheScreen();
    expect(mockUpdates).toContainEqual({
      table: 'business_profile',
      patch: { font_style: 'modern', tax_name: 'GST', tax_rate: 15, address: '1 Rose St', business_number: 'ABN 1', weekly_email: true, offers_injectables: false },
    });
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('owner switches off the Monday email', async () => {
    await render(<Settings />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'No, switch it off' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save brand settings' }));
    expect(await screen.findByText('Your brand settings are saved.')).toBeOnTheScreen();
    expect(mockUpdates).toContainEqual({ table: 'business_profile', patch: expect.objectContaining({ weekly_email: false }) });
  });

  test('other roles can view but not change brand settings', async () => {
    setRole('front_of_house');
    await render(<Settings />);
    expect(await screen.findByText(/Only the business owner can change brand settings/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save brand settings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Upload logo' })).toBeNull();
  });
});

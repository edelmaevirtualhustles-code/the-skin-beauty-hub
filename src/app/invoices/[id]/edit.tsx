import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { InvoiceForm } from '@/components/invoices/InvoiceForm';
import { Loading } from '@/components/Loading';
import { AppText, Button, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { draftFromInvoice, fetchInvoice, type Invoice, saveInvoice } from '@/lib/invoices';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

export default function EditInvoice() {
  const { client, activeBusiness } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, state, retry } = useProfile();
  const [loaded, setLoaded] = useState<{ id: string; invoice: Invoice | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    fetchInvoice(client, id)
      .then((invoice) => live && setLoaded({ id, invoice, error: false }))
      .catch(() => live && setLoaded({ id, invoice: null, error: true }));
    return () => {
      live = false;
    };
  }, [client, id, attempt]);

  const current = loaded?.id === id ? loaded : null;
  if (!activeBusiness || state === 'loading' || !current) return <Loading label="Loading the invoice" />;
  const invoice = current.invoice;
  const canSell = activeBusiness.role === 'owner' || activeBusiness.role === 'front_of_house';

  return (
    <Screen title={invoice ? `Edit ${invoice.number}` : 'Edit invoice'} width="content">
      <Link href={invoice ? `/invoices/${invoice.id}` : '/invoices'} asChild>
        <Button variant="tertiary" label="Back to invoice" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Invoices</AppText>
        <AppText variant="pageHeading">Edit {invoice?.number ?? 'invoice'}</AppText>
      </View>
      {current.error || state === 'error' || !profile ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load this invoice. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={() => { retry(); setAttempt((n) => n + 1); }} />
        </View>
      ) : !invoice ? (
        <Notice tone="error" message="We could not find that invoice." />
      ) : !canSell ? (
        <Notice tone="info" message="Only the owner and front of house team can edit invoices." />
      ) : invoice.status === 'paid' ? (
        <Notice tone="info" message="This invoice is paid. Mark it unpaid first if you need to change it." />
      ) : (
        <InvoiceForm
          initial={draftFromInvoice(invoice)}
          profile={{ ...profile, currency: invoice.currency, tax_name: invoice.tax_name, tax_rate: invoice.tax_rate }}
          number={invoice.number}
          onCancel={() => router.replace(`/invoices/${invoice.id}`)}
          onSave={async (draft, status) => {
            await saveInvoice(client, activeBusiness.id, invoice.id, draft, status).catch(() => {
              throw new Error('We could not save your changes. Check your connection and try again.');
            });
            router.replace(`/invoices/${invoice.id}`);
          }}
        />
      )}
    </Screen>
  );
}

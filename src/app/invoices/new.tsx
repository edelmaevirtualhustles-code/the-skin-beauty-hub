import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { InvoiceForm } from '@/components/invoices/InvoiceForm';
import { Loading } from '@/components/Loading';
import { AppText, Button, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { draftFromInvoice, emptyInvoiceDraft, fetchInvoice, type InvoiceDraft, saveInvoice } from '@/lib/invoices';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

/** New invoice. With ?from=<id> it starts as a copy of that invoice, dated today. */
export default function NewInvoice() {
  const { client, activeBusiness } = useAuth();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { profile, state, retry } = useProfile();
  const [copy, setCopy] = useState<{ from: string; draft: InvoiceDraft | null } | null>(null);

  useEffect(() => {
    if (!from) return;
    let live = true;
    fetchInvoice(client, from)
      .then((inv) => {
        if (!live) return;
        if (!inv) return setCopy({ from, draft: null });
        const fresh = emptyInvoiceDraft();
        setCopy({ from, draft: { ...draftFromInvoice(inv), issue_date: fresh.issue_date, due_date: fresh.due_date } });
      })
      .catch(() => live && setCopy({ from, draft: null }));
    return () => {
      live = false;
    };
  }, [client, from]);

  const canSell = activeBusiness?.role === 'owner' || activeBusiness?.role === 'front_of_house';
  const waitingForCopy = Boolean(from) && copy?.from !== from;
  if (!activeBusiness || state === 'loading' || waitingForCopy) return <Loading label="Getting your invoice ready" />;

  return (
    <Screen title="New invoice" width="content">
      <Link href="/invoices" asChild>
        <Button variant="tertiary" label="Back to invoices" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Invoices</AppText>
        <AppText variant="pageHeading">{from ? 'Duplicate invoice' : 'New invoice'}</AppText>
        <AppText>The invoice number is added when you save, starting at INV-0001.</AppText>
      </View>
      {!canSell ? (
        <Notice tone="info" message="Only the owner and front of house team can create invoices." />
      ) : state === 'error' || !profile ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your business details. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={retry} />
        </View>
      ) : (
        <>
          {from && copy && !copy.draft ? <Notice tone="warning" message="We could not copy that invoice, so this is a blank one." /> : null}
          <InvoiceForm
            initial={copy?.draft ?? emptyInvoiceDraft()}
            profile={profile}
            number="New invoice"
            onCancel={() => router.replace('/invoices')}
            onSave={async (draft, status) => {
              const id = await saveInvoice(client, activeBusiness.id, null, draft, status).catch(() => {
                throw new Error('We could not save this invoice. Check your connection and try again.');
              });
              router.replace(`/invoices/${id}`);
            }}
          />
        </>
      )}
    </Screen>
  );
}


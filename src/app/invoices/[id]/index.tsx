import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { InvoiceDocument } from '@/components/invoices/InvoiceDocument';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fetchInvoice, type Invoice, invoiceText, PAYMENT_METHODS, setInvoicePaid } from '@/lib/invoices';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

type Method = (typeof PAYMENT_METHODS)[number];

export default function InvoiceView() {
  const { client, activeBusiness } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useProfile();
  const [loaded, setLoaded] = useState<{ id: string; invoice: Invoice | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [method, setMethod] = useState<Method>('Card');
  const [choosingMethod, setChoosingMethod] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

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
  if (!activeBusiness || !current) return <Loading label="Loading the invoice" />;
  const invoice = current.invoice;
  const canSell = activeBusiness.role === 'owner' || activeBusiness.role === 'front_of_house';

  async function markPaid(paid: boolean) {
    if (!invoice) return;
    setBusy(true);
    setNotice(null);
    try {
      await setInvoicePaid(client, invoice.id, paid, paid ? method : null);
      setChoosingMethod(false);
      setNotice({ tone: 'success', message: paid ? `${invoice.number} is marked paid by ${method}.` : `${invoice.number} is marked unpaid.` });
      setAttempt((n) => n + 1);
    } catch {
      setNotice({ tone: 'error', message: 'We could not update the payment. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!invoice) return;
    const text = invoiceText(invoice, activeBusiness!.name);
    setNotice(null);
    try {
      if (Platform.OS === 'web') {
        const nav = globalThis.navigator as Navigator | undefined;
        if (nav?.share) {
          await nav.share({ title: `Invoice ${invoice.number}`, text });
        } else if (nav?.clipboard) {
          await nav.clipboard.writeText(text);
          setNotice({ tone: 'success', message: 'The invoice is copied. Paste it into an email or message.' });
        } else {
          throw new Error('no share');
        }
      } else {
        await Share.share({ title: `Invoice ${invoice.number}`, message: text });
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setNotice({ tone: 'error', message: 'We could not share the invoice from this device.' });
    }
  }

  return (
    <Screen title={invoice ? `Invoice ${invoice.number}` : 'Invoice'} width="content">
      <Link href="/invoices" asChild>
        <Button variant="tertiary" label="Back to invoices" />
      </Link>
      {current.error ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load this invoice. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : !invoice ? (
        <Notice tone="error" message="We could not find that invoice. It may have been deleted." />
      ) : (
        <>
          <View style={{ gap: space.sm }}>
            <AppText variant="overline">Invoices</AppText>
            <AppText variant="pageHeading">{invoice.number}</AppText>
          </View>
          {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
          <InvoiceDocument
            invoice={invoice}
            business={{
              name: activeBusiness.name,
              logo_path: activeBusiness.logo_path,
              font_style: activeBusiness.font_style,
              address: profile?.address ?? null,
              business_number: profile?.business_number ?? null,
            }}
          />
          <Card tone="blush">
            <AppText variant="cardHeading">Actions</AppText>
            {canSell && invoice.status !== 'paid' && invoice.status !== 'void' ? (
              choosingMethod ? (
                <View style={{ gap: space.md }}>
                  <ChoiceList label="How did they pay?" value={method} onChange={setMethod} options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} />
                  <Button label={`Confirm paid by ${method}`} loading={busy} onPress={() => markPaid(true)} />
                  <Button variant="tertiary" label="Cancel" disabled={busy} onPress={() => setChoosingMethod(false)} />
                </View>
              ) : (
                <Button label="Record payment" onPress={() => setChoosingMethod(true)} />
              )
            ) : null}
            {canSell && invoice.status === 'paid' ? (
              <Button variant="secondary" label="Mark unpaid" loading={busy} onPress={() => markPaid(false)} />
            ) : null}
            <Button variant="secondary" label={Platform.OS === 'web' ? 'Share or copy as text' : 'Share'} onPress={share} />
            {canSell && invoice.status !== 'paid' ? (
              <Link href={`/invoices/${invoice.id}/edit`} asChild>
                <Button variant="secondary" label="Edit invoice" />
              </Link>
            ) : null}
            {canSell ? (
              <Link href={{ pathname: '/invoices/new', params: { from: invoice.id } }} asChild>
                <Button variant="secondary" label="Duplicate" />
              </Link>
            ) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}

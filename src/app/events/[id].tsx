import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { AssetCard } from '@/components/events/AssetCard';
import { CheckRow } from '@/components/events/CheckRow';
import { TaskList } from '@/components/events/TaskList';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, Notice, Screen, TextField } from '@/components/ui';
import { aiAvailable } from '@/lib/ai';
import { useAuth } from '@/lib/auth';
import { downloadText } from '@/lib/designExport';
import {
  advertisingReviewPrompt,
  ASSETS,
  buildKit,
  CATEGORIES,
  detailsOf,
  duplicateEvent,
  type EventAsset,
  type EventDetails,
  type EventRecord,
  eventPatch,
  type EventStatus,
  fetchAssets,
  fetchEvent,
  fetchTasks,
  formatEventDate,
  GROUP_LABELS,
  kitText,
  saveAssets,
  type Task,
  updateEvent,
  validateEvent,
} from '@/lib/events';
import { copyOrShare } from '@/lib/share';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

type Loaded = { id: string; event: EventRecord | null; assets: EventAsset[]; tasks: Task[]; error: boolean };
type Flash = { tone: 'success' | 'error'; text: string } | null;

export default function EventCampaign() {
  const { client, activeBusiness } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useProfile();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [aiReady, setAiReady] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([fetchEvent(client, id), fetchAssets(client, id), fetchTasks(client, id)])
      .then(([event, assets, tasks]) => live && setLoaded({ id, event, assets, tasks, error: false }))
      .catch(() => live && setLoaded({ id, event: null, assets: [], tasks: [], error: true }));
    return () => {
      live = false;
    };
  }, [client, id, attempt]);

  useEffect(() => {
    let live = true;
    aiAvailable().then((ok) => live && setAiReady(ok));
    return () => {
      live = false;
    };
  }, []);

  const current = loaded?.id === id ? loaded : null;
  if (!activeBusiness || !current) return <Loading label="Loading your event" />;

  const back = (
    <Link href="/events" asChild>
      <Button variant="tertiary" label="Back to events" />
    </Link>
  );
  if (current.error || !current.event) {
    return (
      <Screen title="Event campaign" width="content">
        {back}
        <Notice tone="error" message={current.error ? 'We could not load this event. Check your connection and try again.' : 'We could not find that event.'} />
        {current.error ? <Button variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} /> : null}
      </Screen>
    );
  }

  const set = (patch: Partial<Loaded>) => setLoaded((l) => (l ? { ...l, ...patch } : l));
  return (
    <Campaign
      key={current.event.id}
      event={current.event}
      assets={current.assets}
      tasks={current.tasks}
      aiReady={aiReady}
      profileServices={profile?.services.map((s) => s.name) ?? []}
      offersInjectables={profile?.offers_injectables ?? false}
      back={back}
      onEvent={(event) => set({ event })}
      onAssets={(assets) => set({ assets })}
      onTasks={(tasks) => set({ tasks })}
    />
  );
}

function Campaign({
  event,
  assets,
  tasks,
  aiReady,
  profileServices,
  offersInjectables,
  back,
  onEvent,
  onAssets,
  onTasks,
}: {
  event: EventRecord;
  assets: EventAsset[];
  tasks: Task[];
  aiReady: boolean;
  profileServices: string[];
  offersInjectables: boolean;
  back: React.ReactNode;
  onEvent: (e: EventRecord) => void;
  onAssets: (a: EventAsset[]) => void;
  onTasks: (t: Task[]) => void;
}) {
  const { client, activeBusiness } = useAuth();
  const business = activeBusiness!;
  const canEdit = business.role === 'owner' || business.role === 'integrator';
  const isOwner = business.role === 'owner';
  const [details, setDetails] = useState<EventDetails>(detailsOf(event));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [copyDate, setCopyDate] = useState('');
  const [copyError, setCopyError] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState(false);

  const field = (k: keyof EventDetails) => (v: string) => setDetails((d) => ({ ...d, [k]: v }));
  const serviceChoices = Array.from(new Set([...profileServices, ...details.services])).filter(Boolean);
  const reviewCount = assets.filter((a) => a.status === 'needs_review').length;
  const approvedCount = assets.filter((a) => a.status === 'approved').length;

  async function act(name: string, fn: () => Promise<void>, failure: string) {
    setBusy(name);
    setFlash(null);
    try {
      await fn();
    } catch {
      setFlash({ tone: 'error', text: failure });
    } finally {
      setBusy(null);
    }
  }

  const saveDetails = () => {
    const e = validateEvent(details);
    setErrors(e);
    if (Object.keys(e).length) return;
    return act(
      'details',
      async () => {
        const patch = eventPatch(details);
        await updateEvent(client, event.id, patch);
        onEvent({ ...event, ...patch });
        setFlash({ tone: 'success', text: 'Event details saved. Use “Refresh the kit” to write them into the campaign.' });
      },
      'We could not save the event details. Check your connection and try again.',
    );
  };

  const refreshKit = () =>
    act(
      'refresh',
      async () => {
        const kit = buildKit(event, { businessName: business.name, bookingLink: event.booking_link });
        const approved = new Set(assets.filter((a) => a.status === 'approved').map((a) => a.kind));
        const items = ASSETS.filter((a) => !approved.has(a.kind)).map((a) => ({ kind: a.kind, content: kit[a.kind] }));
        const saved = items.length ? await saveAssets(client, event.id, items, event.services) : [];
        const byKind = new Map(saved.map((a) => [a.kind, a]));
        onAssets(assets.map((a) => byKind.get(a.kind) ?? a).concat(saved.filter((s) => !assets.some((a) => a.kind === s.kind))));
        setFlash({ tone: 'success', text: approved.size ? 'Kit refreshed. Approved pieces were kept as they are.' : 'Kit refreshed from your event details.' });
      },
      'We could not refresh the kit. Try again.',
    );

  const setStatus = (status: EventStatus, done: string) =>
    act(
      status,
      async () => {
        await updateEvent(client, event.id, { status });
        onEvent({ ...event, status });
        setFlash({ tone: 'success', text: done });
      },
      'We could not update the event. Try again.',
    );

  const copyAll = () =>
    act(
      'copyAll',
      async () => {
        const r = await copyOrShare(kitText(event, assets), event.name);
        if (r === 'copied') setFlash({ tone: 'success', text: 'The whole kit is copied.' });
      },
      'We could not copy the kit. Try Export instead.',
    );

  const exportKit = () =>
    act(
      'export',
      async () => {
        const text = kitText(event, assets);
        if (Platform.OS === 'web') downloadText(text, `${event.name.replace(/[^\w-]+/g, '-').toLowerCase()}-campaign-kit.txt`);
        else await copyOrShare(text, event.name);
      },
      'We could not export the kit. Try Copy all instead.',
    );

  const replaceAsset = (a: EventAsset) => onAssets(assets.map((x) => (x.kind === a.kind ? a : x)));

  return (
    <Screen title={event.name} width="content">
      {back}
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">{CATEGORIES[event.category].name}</AppText>
        <AppText variant="pageHeading">{event.name}</AppText>
        <AppText>{`${formatEventDate(event.event_date)}${event.start_time ? ` at ${event.start_time}` : ''}. ${CATEGORIES[event.category].guestPromise}`}</AppText>
        <AppText variant="supporting">{`${assets.length} pieces in the kit, ${approvedCount} approved, ${reviewCount} waiting for review.`}</AppText>
      </View>

      {flash ? <Notice tone={flash.tone} message={flash.text} /> : null}
      {event.status === 'archived' ? <Notice tone="info" message="This event is archived. Restore it to plan with it again." /> : null}
      {event.status === 'completed' ? <Notice tone="success" message="This event is marked as completed." /> : null}
      {offersInjectables ? (
        <Notice
          tone="warning"
          message="Your business offers injectable treatments. This campaign never promotes them. Focus it on consultations, skin education and non-injectable treatments."
        />
      ) : null}
      {reviewCount ? <Notice tone="info" title="Before you publish" message={advertisingReviewPrompt(business.country)} /> : null}

      {canEdit ? (
        <Card>
          <AppText variant="sectionHeading" tone="brand">Event details</AppText>
          <TextField label="Event name" value={details.name} onChangeText={field('name')} error={errors.name} maxLength={80} />
          <TextField label="Date" hint="Year-month-day, like 2027-03-15." value={details.event_date} onChangeText={field('event_date')} error={errors.event_date} />
          <TextField label="Start time (optional)" hint="24-hour time, like 18:30." value={details.start_time} onChangeText={field('start_time')} error={errors.start_time} />
          <TextField label="Location (optional)" value={details.location} onChangeText={field('location')} error={errors.location} maxLength={200} />
          <TextField label="Who it is for (optional)" hint="For example, new clients or VIP clients." value={details.audience} onChangeText={field('audience')} error={errors.audience} maxLength={200} />
          <TextField label="Guest offer (optional)" hint="For example, a gift with every booking on the night." value={details.offer} onChangeText={field('offer')} error={errors.offer} maxLength={200} />
          <TextField label="Number of guests (optional)" value={details.capacity} onChangeText={field('capacity')} error={errors.capacity} keyboardType="number-pad" />
          <TextField label="Budget (optional)" value={details.budget} onChangeText={field('budget')} error={errors.budget} keyboardType="decimal-pad" />
          <TextField label="Booking or RSVP link (optional)" value={details.booking_link} onChangeText={field('booking_link')} error={errors.booking_link} autoCapitalize="none" />
          {serviceChoices.length ? (
            <View style={{ gap: space.xs }} role="group" accessibilityLabel="Services or topics to feature">
              <AppText variant="label">Services or topics to feature</AppText>
              {serviceChoices.map((s) => (
                <CheckRow
                  key={s}
                  label={s}
                  checked={details.services.includes(s)}
                  onToggle={() => setDetails((d) => ({ ...d, services: d.services.includes(s) ? d.services.filter((x) => x !== s) : [...d.services, s] }))}
                />
              ))}
            </View>
          ) : null}
          <Button label="Save event details" loading={busy === 'details'} onPress={saveDetails} />
          <Button variant="secondary" label="Refresh the kit from these details" loading={busy === 'refresh'} onPress={refreshKit} />
          <AppText variant="supporting">Refreshing rewrites every piece that is not approved yet. Approved pieces stay as they are.</AppText>
        </Card>
      ) : null}

      <Card tone="blush">
        <AppText variant="sectionHeading">Share the whole kit</AppText>
        <Button variant="secondary" label="Copy all" loading={busy === 'copyAll'} onPress={copyAll} />
        <Button variant="secondary" label={Platform.OS === 'web' ? 'Export as a text file' : 'Export'} loading={busy === 'export'} onPress={exportKit} />
      </Card>

      {(['before', 'day', 'after'] as const).map((g) => {
        const inGroup = assets.filter((a) => ASSETS.find((x) => x.kind === a.kind)?.group === g);
        if (!inGroup.length) return null;
        return (
          <View key={g} style={{ gap: space.md }}>
            <AppText variant="sectionHeading">{GROUP_LABELS[g]}</AppText>
            {inGroup.map((a) => (
              <AssetCard
                key={a.id}
                asset={a}
                event={event}
                businessName={business.name}
                canEdit={canEdit}
                isOwner={isOwner}
                aiReady={aiReady}
                onSaved={replaceAsset}
                onTask={(t) => onTasks([...tasks, t])}
              />
            ))}
          </View>
        );
      })}

      <TaskList tasks={tasks} onChange={(t) => onTasks(tasks.map((x) => (x.id === t.id ? t : x)))} />

      {canEdit ? (
        <Card>
          <AppText variant="sectionHeading" tone="brand">Next steps</AppText>
          {duplicating ? (
            <View style={{ gap: space.md }}>
              <TextField label="Date for the copy" hint="Year-month-day, like 2027-06-15." value={copyDate} onChangeText={setCopyDate} error={copyError} />
              <Button
                label="Make a copy"
                loading={busy === 'duplicate'}
                onPress={() => {
                  const e = validateEvent({ ...details, event_date: copyDate });
                  if (e.event_date) {
                    setCopyError(e.event_date);
                    return;
                  }
                  setCopyError(null);
                  act(
                    'duplicate',
                    async () => {
                      const newId = await duplicateEvent(client, event.id, copyDate.trim());
                      router.push(`/events/${newId}`);
                    },
                    'We could not copy the event. Try again.',
                  );
                }}
              />
              <Button variant="tertiary" label="Cancel" onPress={() => setDuplicating(false)} />
            </View>
          ) : (
            <Button variant="secondary" label="Run this event again on another date" onPress={() => setDuplicating(true)} />
          )}
          {event.status === 'planned' ? (
            <Button variant="tertiary" label="Mark as completed" loading={busy === 'completed'} onPress={() => setStatus('completed', 'Marked as completed. Well done.')} />
          ) : null}
          {event.status !== 'archived' ? (
            <Button variant="tertiary" label="Archive this event" loading={busy === 'archived'} onPress={() => setStatus('archived', 'Archived. You can restore it any time.')} />
          ) : (
            <Button variant="tertiary" label="Restore this event" loading={busy === 'planned'} onPress={() => setStatus('planned', 'Restored.')} />
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

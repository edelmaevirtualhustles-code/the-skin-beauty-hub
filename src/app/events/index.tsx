import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  buildKit,
  CATEGORIES,
  CATEGORY_ORDER,
  createEvent,
  defaultEventDate,
  type EventCategory,
  type EventRecord,
  fetchEvents,
  formatEventDate,
  hemisphereOf,
  type Quarter,
  QUARTERS,
  quarterOf,
  recommendCategory,
  saveAssets,
  seasonOf,
  validateEvent,
} from '@/lib/events';
import type { BusinessProfile } from '@/lib/onboarding';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

const STATUS_LABEL: Record<EventRecord['status'], string> = { planned: 'Planned', completed: 'Completed', archived: 'Archived' };

export default function EventsPlanner() {
  const { client, activeBusiness } = useAuth();
  const { profile, state: profileState, retry: retryProfile } = useProfile();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(String(thisYear));
  const [events, setEvents] = useState<EventRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Reload on focus, so an event created or changed on its own screen shows here.
  useFocusEffect(
    useCallback(() => {
      if (!activeBusiness) return;
      let live = true;
      fetchEvents(client, activeBusiness.id)
        .then((e) => {
          if (!live) return;
          setEvents(e);
          setFailed(false);
        })
        .catch(() => live && setFailed(true));
      return () => {
        live = false;
      };
      // attempt re-runs the load after Try again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client, activeBusiness, attempt]),
  );

  if (!activeBusiness || profileState === 'loading' || (!events && !failed)) return <Loading label="Getting your events ready" />;
  const canPlan = activeBusiness.role === 'owner' || activeBusiness.role === 'integrator';
  const hemisphere = hemisphereOf(activeBusiness.country);
  const y = Number(year);
  const inYear = (events ?? []).filter((e) => e.event_date.startsWith(year) && e.status !== 'archived');
  const archived = (events ?? []).filter((e) => e.status === 'archived');

  return (
    <Screen title="Events & Community" width="content">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Plan</AppText>
        <AppText variant="pageHeading">Events & Community</AppText>
        <AppText>AI-powered marketing. Human-powered connections. Plan one event each quarter, and we’ll write the whole campaign for you to edit, approve and share.</AppText>
      </View>
      {failed || profileState === 'error' ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your events. Check your connection and try again." />
          <Button
            variant="secondary"
            label="Try again"
            onPress={() => {
              setAttempt((n) => n + 1);
              retryProfile();
            }}
          />
        </View>
      ) : (
        <>
          <ChoiceList
            label="Year"
            value={year}
            onChange={setYear}
            options={[
              { value: String(thisYear), label: String(thisYear) },
              { value: String(thisYear + 1), label: String(thisYear + 1) },
            ]}
          />
          {!canPlan ? <Notice tone="info" message="The owner or a marketing integrator plans events. You can open each one to see its campaign and your tasks." /> : null}
          {QUARTERS.map((q) => (
            <QuarterCard
              key={`${year}-${q}`}
              year={y}
              quarter={q}
              season={seasonOf(q, hemisphere)}
              events={inYear.filter((e) => quarterOf(e.event_date) === q)}
              canPlan={canPlan}
              profile={profile}
              onCreated={(id) => router.push(`/events/${id}`)}
            />
          ))}
          {archived.length ? (
            <Card tone="blush">
              <AppText variant="cardHeading">Archived</AppText>
              {archived.map((e) => (
                <Link key={e.id} href={`/events/${e.id}`} asChild>
                  <Button variant="tertiary" label={`${e.name}, ${formatEventDate(e.event_date)}`} />
                </Link>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function QuarterCard({
  year,
  quarter,
  season,
  events,
  canPlan,
  profile,
  onCreated,
}: {
  year: number;
  quarter: Quarter;
  season: string;
  events: EventRecord[];
  canPlan: boolean;
  profile: BusinessProfile | null;
  onCreated: (id: string) => void;
}) {
  const { client, activeBusiness } = useAuth();
  const business = activeBusiness!;
  const suggested = recommendCategory(quarter, business);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<EventCategory>(suggested);
  const [name, setName] = useState(CATEGORIES[suggested].name);
  const [date, setDate] = useState(defaultEventDate(year, quarter));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = useCallback(
    (c: EventCategory) => {
      // Keep a name the owner typed; otherwise follow the chosen template.
      if (name === CATEGORIES[category].name) setName(CATEGORIES[c].name);
      setCategory(c);
    },
    [name, category],
  );

  async function create() {
    const details = { name, objective: '', event_date: date, start_time: '', location: '', audience: '', offer: '', services: [], capacity: '', budget: '', booking_link: '' };
    const e = validateEvent(details);
    if (date.trim() && !e.event_date && quarterOf(date.trim()) !== quarter) e.event_date = `Pick a date in quarter ${quarter} (or plan it in another quarter).`;
    if (date.trim() && !e.event_date && !date.trim().startsWith(String(year))) e.event_date = `Pick a date in ${year}.`;
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const event = await createEvent(client, business.id, {
        category,
        name: name.trim(),
        event_date: date.trim(),
        booking_link: profile?.booking_link ?? null,
      });
      const kit = buildKit(event, { businessName: business.name, bookingLink: profile?.booking_link ?? null });
      await saveAssets(client, event.id, Object.entries(kit).map(([kind, content]) => ({ kind: kind as keyof typeof kit, content })));
      onCreated(event.id);
    } catch {
      setError('We could not create that event. Check your connection and try again.');
      setBusy(false);
    }
  }

  const options = [suggested, ...CATEGORY_ORDER.filter((c) => c !== suggested)].map((c) => ({
    value: c,
    label: c === suggested ? `${CATEGORIES[c].name} (suggested)` : CATEGORIES[c].name,
    description: CATEGORIES[c].objective,
  }));

  return (
    <Card>
      <AppText variant="overline">{`Quarter ${quarter}, ${season}`}</AppText>
      {events.map((e) => (
        <View key={e.id} style={{ gap: space.xs }}>
          <AppText variant="sectionHeading" tone="brand">{e.name}</AppText>
          <AppText variant="supporting">{`${formatEventDate(e.event_date)} · ${STATUS_LABEL[e.status]}`}</AppText>
          <Link href={`/events/${e.id}`} asChild>
            <Button variant="secondary" label={`Open ${e.name}`} />
          </Link>
        </View>
      ))}
      {!events.length ? (
        <AppText>{`Suggested: ${CATEGORIES[suggested].name}. ${CATEGORIES[suggested].objective}.`}</AppText>
      ) : null}
      {canPlan && !open ? (
        <Button
          variant={events.length ? 'tertiary' : 'primary'}
          label={events.length ? `Plan another event in quarter ${quarter}` : `Plan quarter ${quarter} event`}
          onPress={() => setOpen(true)}
        />
      ) : null}
      {canPlan && open ? (
        <View style={{ gap: space.md }}>
          <ChoiceList label="Event type" value={category} onChange={pick} options={options} />
          <TextField label="Event name" value={name} onChangeText={setName} error={errors.name} maxLength={80} />
          <TextField label="Date" hint="Year-month-day, like 2027-03-15. You can change it later." value={date} onChangeText={setDate} error={errors.event_date} />
          {error ? <Notice tone="error" message={error} /> : null}
          <Button label="Create event and campaign" loading={busy} onPress={create} />
          <Button variant="tertiary" label="Cancel" disabled={busy} onPress={() => setOpen(false)} />
        </View>
      ) : null}
    </Card>
  );
}

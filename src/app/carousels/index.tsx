import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, Notice, Screen, TextField } from '@/components/ui';
import { aiAvailable, runTool } from '@/lib/ai';
import { useAuth } from '@/lib/auth';
import { type Carousel, createCarousel, fetchCarousels, recipe, type Slide, type SlideKind } from '@/lib/carousels';
import { formatEventDate } from '@/lib/events';
import { space } from '@/theme/theme';

export default function Carousels() {
  const { client, activeBusiness, session } = useAuth();
  const [items, setItems] = useState<Carousel[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [aiReady, setAiReady] = useState(false);
  const [topic, setTopic] = useState('');
  const [topicError, setTopicError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'recipe' | 'ai' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!activeBusiness) return;
      let live = true;
      fetchCarousels(client, activeBusiness.id)
        .then((c) => {
          if (!live) return;
          setItems(c);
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

  useEffect(() => {
    let live = true;
    aiAvailable().then((ok) => live && setAiReady(ok));
    return () => {
      live = false;
    };
  }, []);

  if (!activeBusiness || (!items && !failed)) return <Loading label="Getting your carousels" />;
  const canEdit = activeBusiness.role === 'owner' || activeBusiness.role === 'integrator';

  async function create(withAi: boolean) {
    const t = topic.trim();
    if (!t) {
      setTopicError('Add a topic, like “Winter skin in 4 steps”.');
      return;
    }
    if (t.length > 80) {
      setTopicError('Keep the topic under 80 characters.');
      return;
    }
    setTopicError(null);
    setError(null);
    setBusy(withAi ? 'ai' : 'recipe');
    try {
      let slides: Slide[] = recipe(t);
      let caption = '';
      if (withAi && session) {
        const r = await runTool(session.access_token, { business_id: activeBusiness!.id, tool: 'carousel', input: t });
        if (r.slides?.length) {
          slides = r.slides.map((s, i) => ({
            kind: s.kind as SlideKind,
            background: i === 0 || i === r.slides!.length - 1 ? 'brand' : i % 2 ? 'blush' : 'offwhite',
            label: s.label,
            headline: s.headline,
            body: s.body,
            stat: s.stat,
            image_path: null,
            alt_text: '',
          }));
          caption = r.caption ?? '';
        }
      }
      const c = await createCarousel(client, activeBusiness!.id, { title: t, slides, caption });
      router.push(`/carousels/${c.id}`);
    } catch (e) {
      setError(withAi && e instanceof Error ? e.message : 'We could not create that carousel. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen title="Carousels" width="content">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Create</AppText>
        <AppText variant="pageHeading">Carousels</AppText>
        <AppText>Eight slides in your brand: a cover that stops the scroll, the steps, the proof and a call to action. Edit every slide, then download it or copy it to Instagram.</AppText>
      </View>

      {canEdit ? (
        <Card>
          <AppText variant="sectionHeading" tone="brand">New carousel</AppText>
          <TextField label="Topic" hint="For example: 4 steps to calmer winter skin" value={topic} onChangeText={setTopic} error={topicError} maxLength={80} />
          {error ? <Notice tone="error" message={error} /> : null}
          <Button label="Start from the 8-slide recipe" loading={busy === 'recipe'} disabled={busy !== null} onPress={() => create(false)} />
          {aiReady && session ? <Button variant="secondary" label="Write it with AI" loading={busy === 'ai'} disabled={busy !== null} onPress={() => create(true)} /> : null}
          <AppText variant="supporting">Text in [square brackets] is an example. Replace it before the owner approves.</AppText>
        </Card>
      ) : (
        <Notice tone="info" message="The owner or a marketing integrator makes carousels. You can open each one to see and download it." />
      )}

      {failed ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your carousels. Check your connection and try again." />
          <Button variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      ) : (
        <Card tone="white">
          <AppText variant="sectionHeading" tone="brand">Your carousels</AppText>
          {!items?.length ? <AppText variant="supporting">No carousels yet.</AppText> : null}
          {items?.map((c) => (
            <View key={c.id} style={{ gap: space.xs }}>
              <AppText variant="label">{c.title}</AppText>
              <AppText variant="supporting">{`${c.status === 'approved' ? 'Approved' : 'Draft'} · updated ${formatEventDate(c.updated_at.slice(0, 10))}`}</AppText>
              <Link href={`/carousels/${c.id}`} asChild>
                <Button variant="secondary" label={`Open ${c.title}`} />
              </Link>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

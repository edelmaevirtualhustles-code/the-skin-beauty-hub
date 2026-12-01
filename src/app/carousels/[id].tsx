import * as ImagePicker from 'expo-image-picker';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { aiAvailable, runTool } from '@/lib/ai';
import { useAuth } from '@/lib/auth';
import { logoDataUrl } from '@/lib/brand';
import {
  approvalProblems,
  approveCarousel,
  BACKGROUNDS,
  blankSlide,
  type Carousel,
  deleteCarousel,
  duplicateSlide,
  fetchCarousel,
  layoutCarousel,
  MAX_SLIDES,
  moveSlide,
  photoDataUrl,
  removeSlide,
  saveCarousel,
  type Slide,
  SLIDE_KINDS,
  slideFileName,
  type SlideKind,
  slideWarnings,
  uploadPhoto,
  validatePhoto,
} from '@/lib/carousels';
import { canDownload, downloadPng, downloadSvg } from '@/lib/designExport';
import { toSvg } from '@/lib/designs';
import { captionCheck } from '@/lib/instagram';
import { ACCENTS } from '@/lib/invoices';
import { copyOrShare } from '@/lib/share';
import { useProfile } from '@/lib/useProfile';
import { colors, layout, radius, space } from '@/theme/theme';

type Flash = { tone: 'success' | 'error' | 'info'; text: string } | null;

export default function CarouselScreen() {
  const { client, activeBusiness } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loaded, setLoaded] = useState<{ id: string; data: { carousel: Carousel; slides: Slide[] } | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    fetchCarousel(client, id)
      .then((data) => live && setLoaded({ id, data, error: false }))
      .catch(() => live && setLoaded({ id, data: null, error: true }));
    return () => {
      live = false;
    };
  }, [client, id, attempt]);

  const current = loaded?.id === id ? loaded : null;
  if (!activeBusiness || !current) return <Loading label="Opening your carousel" />;
  const back = (
    <Link href="/carousels" asChild>
      <Button variant="tertiary" label="Back to carousels" />
    </Link>
  );
  if (!current.data) {
    return (
      <Screen title="Carousel" width="content">
        {back}
        <Notice tone="error" message={current.error ? 'We could not load this carousel. Check your connection and try again.' : 'We could not find that carousel.'} />
        {current.error ? <Button variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} /> : null}
      </Screen>
    );
  }
  return <Editor key={current.data.carousel.id} initial={current.data} back={back} />;
}

function Editor({ initial, back }: { initial: { carousel: Carousel; slides: Slide[] }; back: React.ReactNode }) {
  const { client, activeBusiness, session } = useAuth();
  const business = activeBusiness!;
  const { profile } = useProfile();
  const { width: windowWidth } = useWindowDimensions();
  const canEdit = business.role === 'owner' || business.role === 'integrator';
  const isOwner = business.role === 'owner';

  const [carousel, setCarousel] = useState(initial.carousel);
  const [title, setTitle] = useState(initial.carousel.title);
  const [caption, setCaption] = useState(initial.carousel.caption);
  const [accent, setAccent] = useState(initial.carousel.accent);
  const [slides, setSlides] = useState<Slide[]>(initial.slides);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState(0);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [aiReady, setAiReady] = useState(false);
  const [logo, setLogo] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    aiAvailable().then((ok) => live && setAiReady(ok));
    if (business.logo_path) logoDataUrl(client, business.logo_path).then((u) => live && setLogo(u));
    return () => {
      live = false;
    };
  }, [client, business.logo_path]);

  const photoPaths = slides.map((s) => s.image_path).filter((p): p is string => Boolean(p));
  const missing = photoPaths.filter((p) => !(p in photos)).join('|');
  useEffect(() => {
    if (!missing) return;
    let live = true;
    for (const p of missing.split('|')) {
      photoDataUrl(client, p).then((u) => live && setPhotos((m) => ({ ...m, [p]: u ?? '' })));
    }
    return () => {
      live = false;
    };
  }, [client, missing]);

  const ctx = { accent, fontStyle: business.font_style, handle: profile?.instagram_handle ?? '', photos, logo };
  const designs = useMemo(() => layoutCarousel(slides, ctx), [slides, accent, business.font_style, profile?.instagram_handle, photos, logo]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = Math.min(selected, slides.length - 1);
  const slide = slides[sel]!;
  const warnings = slideWarnings(slides);
  const problems = approvalProblems(slides, caption);
  const cap = captionCheck(caption);
  const previewWidth = Math.min(420, windowWidth - layout.gutterMobile * 2 - space.xl * 2);

  const update = (patch: Partial<Slide>) => {
    setSlides((all) => all.map((s, i) => (i === sel ? { ...s, ...patch } : s)));
    setDirty(true);
  };
  const setAll = (next: Slide[], focus = sel) => {
    setSlides(next);
    setSelected(Math.max(0, Math.min(focus, next.length - 1)));
    setDirty(true);
  };

  async function act(name: string, fn: () => Promise<void>, failure: string) {
    setBusy(name);
    setFlash(null);
    try {
      await fn();
    } catch (e) {
      setFlash({ tone: 'error', text: name === 'ai' && e instanceof Error ? e.message : failure });
    } finally {
      setBusy(null);
    }
  }

  const save = () => {
    if (!title.trim()) {
      setFlash({ tone: 'error', text: 'Give the carousel a title.' });
      return;
    }
    return act(
      'save',
      async () => {
        const c = await saveCarousel(client, carousel.id, { title, caption, accent, slides });
        setCarousel(c);
        setDirty(false);
        setFlash({ tone: 'success', text: c.status === 'approved' ? 'Saved. It is still approved.' : 'Saved.' });
      },
      'We could not save the carousel. Check your connection and try again.',
    );
  };

  const addPhoto = () =>
    act(
      'photo',
      async () => {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
        if (result.canceled || !result.assets?.[0]) return;
        const asset = result.assets[0];
        const problem = validatePhoto({ mimeType: asset.mimeType, size: asset.fileSize });
        if (problem) {
          setFlash({ tone: 'error', text: problem });
          return;
        }
        const body = asset.file ?? (await (await fetch(asset.uri)).arrayBuffer());
        const path = await uploadPhoto(client, business.id, body, asset.mimeType!);
        update({ image_path: path });
        setFlash({ tone: 'info', text: 'Photo added. Save to keep it.' });
      },
      'We could not upload that photo. Try again.',
    );

  const download = (type: 'image/png' | 'image/jpeg') =>
    act(
      `dl-${type}`,
      async () => {
        for (let i = 0; i < designs.length; i++) await downloadPng(designs[i]!, slideFileName(title, i, type === 'image/png' ? 'png' : 'jpg'), type);
        setFlash({ tone: 'success', text: `Downloaded ${designs.length} slides.` });
      },
      'We could not download the slides. Try again.',
    );

  const kindLabel = (k: SlideKind) => SLIDE_KINDS.find((x) => x.value === k)!.label;

  return (
    <Screen title={title || 'Carousel'} width="content">
      {back}
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Carousel</AppText>
        <AppText variant="pageHeading">{carousel.title}</AppText>
        <AppText variant="supporting">{`${slides.length} slides · ${carousel.status === 'approved' ? 'Approved' : 'Draft'}${dirty ? ' · unsaved changes' : ''}`}</AppText>
      </View>
      {flash ? <Notice tone={flash.tone} message={flash.text} /> : null}

      <View style={{ gap: space.md, alignItems: 'center' }}>
        <View
          style={[styles.frame, { width: previewWidth, height: (previewWidth * 1350) / 1080 }]}
          role="img"
          accessibilityLabel={`Slide ${sel + 1} of ${slides.length}: ${[slide.label, slide.stat, slide.headline, slide.body].filter(Boolean).join('. ')}`}
        >
          <SvgXml xml={toSvg(designs[sel]!)} width="100%" height="100%" />
        </View>
        <View style={styles.thumbs} role="tablist" accessibilityLabel="Slides">
          {designs.map((d, i) => (
            <Pressable
              key={i}
              role="tab"
              aria-selected={i === sel}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === sel }}
              accessibilityLabel={`Slide ${i + 1}, ${kindLabel(slides[i]!.kind)}`}
              onPress={() => setSelected(i)}
              style={[styles.thumb, i === sel && styles.thumbOn]}
            >
              <SvgXml xml={toSvg(d)} width="100%" height="100%" />
            </Pressable>
          ))}
        </View>
      </View>

      {canEdit ? (
        <Card>
          <AppText variant="sectionHeading" tone="brand">{`Slide ${sel + 1}: ${kindLabel(slide.kind)}`}</AppText>
          {warnings.filter((w) => w.slide === sel + 1).map((w) => (
            <Notice key={w.message} tone="warning" message={w.message} />
          ))}
          <TextField label="Small label" hint="Lowercase, in brackets, like (winter skin)" value={slide.label} onChangeText={(v) => update({ label: v })} maxLength={40} />
          {slide.kind === 'stat' ? <TextField label="The number" hint="Only a real number, like 3× or 70%" value={slide.stat} onChangeText={(v) => update({ stat: v })} maxLength={12} /> : null}
          <TextField label={slide.kind === 'cover' ? 'Hook' : 'Headline'} value={slide.headline} onChangeText={(v) => update({ headline: v })} maxLength={140} multiline />
          <TextField label="Text" hint="Up to 40 words" value={slide.body} onChangeText={(v) => update({ body: v })} maxLength={400} multiline />
          <ChoiceList label="Background" value={slide.background} onChange={(v) => update({ background: v })} options={BACKGROUNDS} />
          <View style={styles.row}>
            <Button variant="secondary" label={slide.image_path ? 'Replace photo' : 'Add a photo'} loading={busy === 'photo'} onPress={addPhoto} />
            {slide.image_path ? <Button variant="tertiary" label="Remove photo" onPress={() => update({ image_path: null, alt_text: '' })} /> : null}
          </View>
          {slide.image_path ? <TextField label="Photo description" hint="For people using screen readers" value={slide.alt_text} onChangeText={(v) => update({ alt_text: v })} maxLength={300} /> : null}
          <View style={styles.row}>
            <Button variant="tertiary" label="Move earlier" disabled={sel === 0} onPress={() => setAll(moveSlide(slides, sel, sel - 1), sel - 1)} />
            <Button variant="tertiary" label="Move later" disabled={sel === slides.length - 1} onPress={() => setAll(moveSlide(slides, sel, sel + 1), sel + 1)} />
            <Button variant="tertiary" label="Duplicate slide" disabled={slides.length >= MAX_SLIDES} onPress={() => setAll(duplicateSlide(slides, sel), sel + 1)} />
            <Button variant="tertiary" label="Delete slide" disabled={slides.length <= 2} onPress={() => setAll(removeSlide(slides, sel), sel - 1)} />
          </View>
          {adding ? (
            <ChoiceList
              label="Add which kind of slide?"
              value={null}
              onChange={(k) => {
                setAll([...slides, blankSlide(k)], slides.length);
                setAdding(false);
              }}
              options={SLIDE_KINDS}
            />
          ) : (
            <Button variant="secondary" label="Add a slide" disabled={slides.length >= MAX_SLIDES} onPress={() => setAdding(true)} />
          )}
        </Card>
      ) : null}

      <Card>
        <AppText variant="sectionHeading" tone="brand">Caption</AppText>
        {canEdit ? (
          <>
            <TextField label="Carousel title" hint="Only you see this" value={title} onChangeText={(v) => { setTitle(v); setDirty(true); }} maxLength={80} />
            <TextField label="Caption" value={caption} onChangeText={(v) => { setCaption(v); setDirty(true); }} maxLength={2200} multiline />
          </>
        ) : (
          <AppText selectable>{caption || 'No caption yet.'}</AppText>
        )}
        <AppText variant="label">What people see before “more”</AppText>
        <AppText>{cap.preview || 'Your first line shows here.'}</AppText>
        {cap.checks.map((c) => (
          <AppText key={c.text} variant="supporting">{`${c.ok ? '✓' : '•'} ${c.text}`}</AppText>
        ))}
        {canEdit && aiReady && session ? (
          <Button
            variant="tertiary"
            label="Write the caption with AI"
            loading={busy === 'ai'}
            onPress={() =>
              act(
                'ai',
                async () => {
                  const brief = slides.map((s, i) => `Slide ${i + 1}: ${[s.label, s.stat, s.headline, s.body].filter(Boolean).join(' / ')}`).join('\n');
                  const r = await runTool(session.access_token, { business_id: business.id, tool: 'caption', input: `A carousel titled "${title}".\n${brief}` });
                  setCaption(r.content);
                  setDirty(true);
                  setFlash({ tone: 'info', text: `Here is the AI caption. Read it, change anything, then save. ${r.remaining} AI rewrites left today.` });
                },
                'AI writing is not available right now.',
              )
            }
          />
        ) : null}
        <Button variant="secondary" label="Copy caption" disabled={!caption.trim()} onPress={() => act('copy', async () => { if ((await copyOrShare(caption, title)) === 'copied') setFlash({ tone: 'success', text: 'Caption copied.' }); }, 'We could not copy the caption.')} />
      </Card>

      {canEdit ? (
        <Card>
          <ChoiceList label="Brand colour" value={accent} onChange={(v) => { setAccent(v); setDirty(true); }} options={ACCENTS.map((a) => ({ value: a.value, label: a.label }))} />
          <Button label="Save carousel" loading={busy === 'save'} disabled={!dirty} onPress={save} />
        </Card>
      ) : null}

      <Card tone="blush">
        <AppText variant="sectionHeading">Approve and share</AppText>
        {problems.length ? <Notice tone="warning" title="Before it can be approved" message={problems.join(' ')} /> : null}
        {isOwner && carousel.status !== 'approved' ? (
          <Button
            label="Approve carousel"
            disabled={dirty || problems.length > 0}
            loading={busy === 'approve'}
            onPress={() => act('approve', async () => { setCarousel(await approveCarousel(client, carousel.id)); setFlash({ tone: 'success', text: 'Approved and ready to post.' }); }, 'We could not approve the carousel. Try again.')}
          />
        ) : null}
        {isOwner && dirty ? <AppText variant="supporting">Save your changes before approving.</AppText> : null}
        {carousel.status === 'approved' ? <AppText>Approved. Download the slides and post them with the caption.</AppText> : null}
        {canDownload ? (
          <>
            <Button variant="secondary" label="Download all slides (PNG)" loading={busy === 'dl-image/png'} disabled={busy !== null} onPress={() => download('image/png')} />
            <Button variant="secondary" label="Download all slides (JPEG)" loading={busy === 'dl-image/jpeg'} disabled={busy !== null} onPress={() => download('image/jpeg')} />
            <Button variant="tertiary" label={`Slide ${sel + 1} as SVG for Canva`} onPress={() => downloadSvg(toSvg(designs[sel]!), slideFileName(title, sel, 'svg'))} />
          </>
        ) : (
          <Notice tone="info" message="Open the web app to download the slides." />
        )}
        <AppText variant="supporting">Posting straight to Instagram arrives once your Instagram account can be connected.</AppText>
      </Card>

      {canEdit ? (
        confirmDelete ? (
          <View style={styles.row}>
            <Button variant="secondary" label="Yes, delete this carousel" loading={busy === 'delete'} onPress={() => act('delete', async () => { await deleteCarousel(client, carousel.id); router.replace('/carousels'); }, 'We could not delete the carousel.')} />
            <Button variant="tertiary" label="Keep it" onPress={() => setConfirmDelete(false)} />
          </View>
        ) : (
          <Button variant="tertiary" label="Delete carousel" onPress={() => setConfirmDelete(true)} />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border.soft },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  thumb: { width: 64, height: 80, borderRadius: 6, overflow: 'hidden', borderWidth: 2, borderColor: colors.border.soft },
  thumbOn: { borderColor: colors.brand.primary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});

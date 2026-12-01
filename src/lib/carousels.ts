/**
 * The carousel editor: the 8-slide recipe from the brand guide, slide layout
 * (drawn with the same shapes as Branded designs, so preview, PNG/JPEG and
 * SVG all match), checks before approval, and saving through Supabase.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { colors, type FontStyle, fontFamily, headingFamily } from '@/theme/theme';
import { type Design, type Shape, wrap } from './designs';
import { safeguardIssues } from './events';

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const MIN_SLIDES = 2;
export const MAX_SLIDES = 10;

export type SlideKind = 'cover' | 'stat' | 'step' | 'proof' | 'cta';
export type SlideBackground = 'brand' | 'blush' | 'offwhite';

export const SLIDE_KINDS: { value: SlideKind; label: string; description: string }[] = [
  { value: 'cover', label: 'Cover', description: 'A small label and the hook that stops the scroll.' },
  { value: 'stat', label: 'Why this matters', description: 'One number, in one sentence.' },
  { value: 'step', label: 'Step', description: 'A number badge, a short headline and up to 40 words.' },
  { value: 'proof', label: 'Proof', description: 'A real photo, screenshot or client result.' },
  { value: 'cta', label: 'Call to action', description: 'What to do next, with your handle.' },
];
export const BACKGROUNDS: { value: SlideBackground; label: string }[] = [
  { value: 'brand', label: 'Brand colour' },
  { value: 'blush', label: 'Soft blush' },
  { value: 'offwhite', label: 'Off white' },
];

export type Slide = {
  kind: SlideKind;
  background: SlideBackground;
  label: string;
  headline: string;
  body: string;
  stat: string;
  image_path: string | null;
  alt_text: string;
};

export type Carousel = {
  id: string;
  business_id: string;
  title: string;
  caption: string;
  accent: string;
  event_id: string | null;
  status: 'draft' | 'approved';
  approved_at: string | null;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// The recipe
// ---------------------------------------------------------------------------

/** Text in square brackets is an example the member must replace before approving. */
export const PLACEHOLDER = /\[[^\]]+\]/;

export const blankSlide = (kind: SlideKind, background: SlideBackground = kind === 'cover' || kind === 'cta' ? 'brand' : 'blush'): Slide => ({
  kind,
  background,
  label: kind === 'stat' ? '(why this matters)' : kind === 'proof' ? '(the proof)' : kind === 'cta' ? '(want to book?)' : '',
  headline: kind === 'cta' ? 'Comment GLOW' : '[Your headline]',
  body: kind === 'cta' ? 'and we’ll send you the details' : kind === 'cover' ? '' : '[Up to 40 words]',
  stat: kind === 'stat' ? '[3×]' : '',
  image_path: null,
  alt_text: '',
});

/** The 8-slide recipe: burgundy cover, blush middle, burgundy close. */
export function recipe(topic: string): Slide[] {
  const t = topic.trim() || '[Your topic]';
  const label = `(${t.toLowerCase().replace(/[.!?]+$/, '').slice(0, 36)})`;
  const step = (n: number): Slide => ({
    ...blankSlide('step', n % 2 ? 'blush' : 'offwhite'),
    headline: `[Tip ${n}: one clear action]`,
    body: '[Why it helps, in up to 40 words]',
  });
  return [
    { ...blankSlide('cover'), label, headline: t },
    { ...blankSlide('stat'), body: '[One sentence on why this matters, and where the number comes from]' },
    step(1),
    step(2),
    step(3),
    step(4),
    { ...blankSlide('proof'), headline: '[A real result, shared with permission]', body: '[Add a photo or screenshot, or describe the result]' },
    blankSlide('cta'),
  ];
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export type SlideWarning = { slide: number; message: string };

/** Friendly warnings shown while editing. They don't block saving. */
export function slideWarnings(slides: Slide[]): SlideWarning[] {
  const out: SlideWarning[] = [];
  slides.forEach((s, i) => {
    const n = i + 1;
    if (s.kind === 'cover' && wrap(s.headline, 20, 99).length > 4) out.push({ slide: n, message: 'The hook runs past four lines. Shorter hooks stop the scroll.' });
    if (words(s.body) > 40) out.push({ slide: n, message: `The text is ${words(s.body)} words. Keep it to 40 or fewer.` });
    if (!s.headline.trim() && !s.stat.trim()) out.push({ slide: n, message: 'This slide has no headline.' });
    if (s.image_path && !s.alt_text.trim()) out.push({ slide: n, message: 'Add a short description of the photo for people using screen readers.' });
  });
  return out;
}

/** Reasons the owner cannot approve yet. Empty means ready. */
export function approvalProblems(slides: Slide[], caption: string): string[] {
  const out: string[] = [];
  if (slides.length < MIN_SLIDES || slides.length > MAX_SLIDES) out.push(`A carousel has ${MIN_SLIDES} to ${MAX_SLIDES} slides.`);
  const marked = slides.flatMap((s, i) => ([s.label, s.headline, s.body, s.stat].some((x) => PLACEHOLDER.test(x)) ? [i + 1] : []));
  if (marked.length === 1) out.push(`Slide ${marked[0]} still has example text in [square brackets].`);
  if (marked.length > 1) out.push(`Slides ${marked.slice(0, -1).join(', ')} and ${marked.at(-1)} still have example text in [square brackets].`);
  const all = [caption, ...slides.flatMap((s) => [s.label, s.headline, s.body, s.stat])].join('\n');
  for (const issue of safeguardIssues(all)) out.push(issue);
  return out;
}

/** Alt text written from the slide when the member hasn't written one. */
export const altTextFor = (s: Slide) => s.alt_text.trim() || [s.stat, s.headline, s.body].filter((x) => x.trim()).join('. ').slice(0, 300);

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export type SlideContext = {
  accent: string;
  fontStyle: FontStyle;
  handle: string;
  /** Data URLs, keyed by storage path, for photos that have loaded. */
  photos: Record<string, string>;
  logo: string | null;
};

/** Lays out one slide at 1080 x 1350. */
export function layoutSlide(s: Slide, index: number, total: number, ctx: SlideContext, stepNumber = 0): Design {
  const W = SLIDE_W;
  const H = SLIDE_H;
  const cx = W / 2;
  const dark = s.background === 'brand';
  const bg = dark ? ctx.accent : s.background === 'blush' ? colors.surface.blush : colors.surface.alt;
  const ink = dark ? colors.text.onBrand : colors.text.primary;
  const head = dark ? colors.text.onBrand : ctx.accent;
  const labelInk = dark ? colors.surface.blush : ctx.accent;
  const serif = headingFamily(ctx.fontStyle);
  const shapes: Shape[] = [{ type: 'rect', x: 0, y: 0, w: W, h: H, fill: bg }];
  const block: Shape[] = [];
  let y = 0;

  const text = (t: string, size: number, font: string, weight: 400 | 500 | 600 | 700, fill: string, maxChars: number, maxLines: number, gap = 0.28) => {
    for (const line of wrap(t, maxChars, maxLines)) {
      y += size;
      block.push({ type: 'text', x: cx, y, text: line, size, font, weight, fill, anchor: 'middle' });
      y += Math.round(size * gap);
    }
  };

  if (s.label.trim()) {
    text(s.label.trim(), 30, fontFamily.regular, 400, labelInk, 48, 1);
    y += 40;
  }
  if (s.kind === 'step' && stepNumber > 0) {
    block.push({ type: 'rect', x: cx - 60, y, w: 120, h: 120, fill: dark ? colors.surface.base : colors.brand.deep, radius: 60 });
    block.push({ type: 'text', x: cx, y: y + 82, text: String(stepNumber), size: 56, font: serif, weight: 700, fill: dark ? ctx.accent : colors.text.onBrand, anchor: 'middle' });
    y += 170;
  }
  if (s.stat.trim()) {
    text(s.stat.trim(), 200, serif, 700, head, 8, 1, 0.1);
    block.push({ type: 'rect', x: cx - 90, y: y + 10, w: 180, h: 4, fill: dark ? colors.surface.blush : colors.border.soft });
    y += 60;
  }
  if (s.headline.trim()) {
    const big = s.kind === 'cover' || s.kind === 'cta';
    text(s.headline.trim(), big ? 78 : 58, serif, 700, big ? ink : head, big ? 20 : 26, big ? 4 : 3, 0.22);
    y += 36;
  }
  const photo = s.image_path ? ctx.photos[s.image_path] : undefined;
  if (photo) {
    block.push({ type: 'rect', x: cx - 390, y, w: 780, h: 520, fill: colors.surface.base, stroke: colors.border.soft, strokeWidth: 4, radius: 8 });
    block.push({ type: 'image', x: cx - 374, y: y + 16, w: 748, h: 488, href: photo });
    y += 560;
  }
  if (s.body.trim()) {
    text(s.body.trim(), 36, fontFamily.regular, 400, dark ? colors.surface.blush : ink, 44, 7, 0.45);
  }

  // Centre the block vertically, leaving room for the footer.
  const top = Math.max(120, Math.round((H - 120 - y) / 2));
  for (const sh of block) shapes.push({ ...sh, y: sh.y + top } as Shape);

  if (s.kind === 'cover' && ctx.logo && !dark) shapes.push({ type: 'image', x: 64, y: 56, w: 140, h: 90, href: ctx.logo });
  if (s.kind === 'cta' && ctx.handle) {
    shapes.push({ type: 'text', x: cx, y: H - 72, text: `@${ctx.handle}`, size: 30, font: fontFamily.medium, weight: 500, fill: ink, anchor: 'middle' });
  }
  shapes.push({ type: 'text', x: W - 70, y: H - 72, text: `${index + 1} / ${total}`, size: 26, font: fontFamily.regular, weight: 400, fill: dark ? colors.surface.blush : ink, anchor: 'middle' });
  return { width: W, height: H, shapes };
}

/** Lays out every slide, numbering the step badges in order. */
export function layoutCarousel(slides: Slide[], ctx: SlideContext): Design[] {
  let step = 0;
  return slides.map((s, i) => layoutSlide(s, i, slides.length, ctx, s.kind === 'step' ? ++step : 0));
}

export function slideFileName(title: string, index: number, ext: 'png' | 'jpg' | 'svg'): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'carousel';
  return `${base}-slide-${String(index + 1).padStart(2, '0')}.${ext}`;
}

// ---------------------------------------------------------------------------
// Editing helpers
// ---------------------------------------------------------------------------

export function moveSlide(slides: Slide[], from: number, to: number): Slide[] {
  if (to < 0 || to >= slides.length || from === to) return slides;
  const next = [...slides];
  const [s] = next.splice(from, 1);
  next.splice(to, 0, s!);
  return next;
}

export const duplicateSlide = (slides: Slide[], i: number) => (slides.length >= MAX_SLIDES ? slides : [...slides.slice(0, i + 1), { ...slides[i]! }, ...slides.slice(i + 1)]);
export const removeSlide = (slides: Slide[], i: number) => (slides.length <= MIN_SLIDES ? slides : slides.filter((_, j) => j !== i));

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

const CAROUSEL_COLUMNS = 'id, business_id, title, caption, accent, event_id, status, approved_at, updated_at';
const SLIDE_COLUMNS = 'kind, background, label, headline, body, stat, image_path, alt_text';
export const PHOTO_BUCKET = 'carousel-images';
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export async function fetchCarousels(client: SupabaseClient, businessId: string): Promise<Carousel[]> {
  const { data, error } = await client.from('carousels').select(CAROUSEL_COLUMNS).eq('business_id', businessId).order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Carousel[];
}

export async function fetchCarousel(client: SupabaseClient, id: string): Promise<{ carousel: Carousel; slides: Slide[] } | null> {
  const { data, error } = await client.from('carousels').select(CAROUSEL_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const s = await client.from('carousel_slides').select(SLIDE_COLUMNS).eq('carousel_id', id).order('position');
  if (s.error) throw s.error;
  return { carousel: data as Carousel, slides: (s.data ?? []) as Slide[] };
}

/** Creates a carousel and saves its first slides. */
export async function createCarousel(
  client: SupabaseClient,
  businessId: string,
  input: { title: string; slides: Slide[]; caption?: string; accent?: string; event_id?: string | null },
): Promise<Carousel> {
  const { data, error } = await client
    .from('carousels')
    .insert({ business_id: businessId, title: input.title.trim(), caption: input.caption ?? '', accent: input.accent ?? colors.brand.primary, event_id: input.event_id ?? null })
    .select('id')
    .single();
  if (error) throw error;
  return saveCarousel(client, (data as { id: string }).id, { title: input.title, caption: input.caption ?? '', accent: input.accent ?? colors.brand.primary, slides: input.slides });
}

export async function saveCarousel(client: SupabaseClient, id: string, c: { title: string; caption: string; accent: string; slides: Slide[] }): Promise<Carousel> {
  const { data, error } = await client.rpc('save_carousel', {
    p_carousel_id: id,
    p_title: c.title.trim(),
    p_caption: c.caption,
    p_accent: c.accent,
    p_slides: c.slides.map((s) => ({ ...s, alt_text: s.image_path ? altTextFor(s) : s.alt_text })),
  });
  if (error) throw error;
  return data as Carousel;
}

export async function approveCarousel(client: SupabaseClient, id: string): Promise<Carousel> {
  const { data, error } = await client.rpc('approve_carousel', { p_carousel_id: id });
  if (error) throw error;
  return data as Carousel;
}

export async function deleteCarousel(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('carousels').delete().eq('id', id);
  if (error) throw error;
}

export function validatePhoto(file: { mimeType?: string | null; size?: number | null }): string | null {
  if (!file.mimeType || !['image/png', 'image/jpeg', 'image/webp'].includes(file.mimeType)) return 'Choose a PNG, JPG or WebP photo.';
  if (file.size != null && file.size > PHOTO_MAX_BYTES) return 'That photo is over 5 MB. Choose a smaller one.';
  return null;
}

export async function uploadPhoto(client: SupabaseClient, businessId: string, body: Blob | ArrayBuffer, mimeType: string): Promise<string> {
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${businessId}/photo-${Date.now()}.${ext}`;
  const { error } = await client.storage.from(PHOTO_BUCKET).upload(path, body, { contentType: mimeType, upsert: false });
  if (error) throw error;
  return path;
}

/** Downloads a private photo as a data: URL, so slides can embed it (the CSP allows data: images). */
export async function photoDataUrl(client: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await client.storage.from(PHOTO_BUCKET).download(path);
  if (error || !data) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(data);
  });
}

/**
 * Branded post and story designs (Demand, Gaps and App Review, recommendation 6).
 *
 * A design is laid out once as a list of simple shapes, then drawn two ways:
 * as SVG for the in-app preview and the vector download, and onto a canvas
 * for the PNG download on web. Both use the app's loaded fonts by name.
 */
import { colors, type FontStyle, fontFamily, headingFamily } from '@/theme/theme';

export type DesignInput = {
  businessName: string;
  headline: string;
  price: string | null;
  offer: string;
  cta: string;
  accent: string;
  fontStyle: FontStyle;
  /** A data: URL for the logo, or null to show the business name instead. */
  logo: string | null;
};

export type TemplateId = 'offer-dark' | 'offer-light' | 'price-card' | 'story-dark' | 'story-light';

export const TEMPLATES: readonly { id: TemplateId; name: string; width: number; height: number; kind: 'Post' | 'Story' }[] = [
  { id: 'offer-dark', name: 'Offer post, burgundy', width: 1080, height: 1080, kind: 'Post' },
  { id: 'offer-light', name: 'Offer post, light', width: 1080, height: 1080, kind: 'Post' },
  { id: 'price-card', name: 'Price card post', width: 1080, height: 1350, kind: 'Post' },
  { id: 'story-dark', name: 'Story, burgundy', width: 1080, height: 1920, kind: 'Story' },
  { id: 'story-light', name: 'Story, light', width: 1080, height: 1920, kind: 'Story' },
];

export type Shape =
  | { type: 'rect'; x: number; y: number; w: number; h: number; fill: string; radius?: number; stroke?: string; strokeWidth?: number }
  | { type: 'text'; x: number; y: number; text: string; size: number; font: string; weight: 400 | 500 | 600 | 700; fill: string; anchor: 'start' | 'middle' }
  | { type: 'image'; x: number; y: number; w: number; h: number; href: string };

export type Design = { width: number; height: number; shapes: Shape[] };

/**
 * Splits text into lines of roughly maxChars, breaking at spaces. Character
 * counts approximate width well enough for short marketing copy.
 */
export function wrap(text: string, maxChars: number, maxLines = 3): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]!.replace(/[.,;:!?]?$/, '')}…`;
    return kept;
  }
  return lines;
}

/** Lays out one template for the given content. */
export function layoutDesign(id: TemplateId, input: DesignInput): Design {
  const t = TEMPLATES.find((x) => x.id === id)!;
  const W = t.width;
  const H = t.height;
  const dark = id === 'offer-dark' || id === 'story-dark';
  const bg = dark ? input.accent : colors.surface.base;
  const ink = dark ? colors.text.onBrand : colors.text.primary;
  const accentInk = dark ? colors.text.onBrand : input.accent;
  const heading = headingFamily(input.fontStyle);
  const story = t.kind === 'Story';
  const cx = W / 2;
  const s: Shape[] = [{ type: 'rect', x: 0, y: 0, w: W, h: H, fill: bg }];

  if (!dark) {
    // Light designs get a blush panel and an accent frame.
    s.push({ type: 'rect', x: 40, y: 40, w: W - 80, h: H - 80, fill: colors.surface.blush, radius: 24 });
    s.push({ type: 'rect', x: 40, y: 40, w: W - 80, h: H - 80, fill: 'none', radius: 24, stroke: input.accent, strokeWidth: 6 });
  }

  // Logo, or the business name in the heading font.
  const logoTop = story ? 200 : 110;
  if (input.logo) {
    s.push({ type: 'image', x: cx - 170, y: logoTop, w: 340, h: 150, href: input.logo });
  } else {
    s.push({ type: 'text', x: cx, y: logoTop + 100, text: input.businessName, size: 52, font: heading, weight: 700, fill: accentInk, anchor: 'middle' });
  }

  let y = story ? 640 : id === 'price-card' ? 420 : 400;
  if (input.offer.trim()) {
    for (const line of wrap(input.offer.toUpperCase(), story ? 30 : 34, 2)) {
      s.push({ type: 'text', x: cx, y, text: line, size: 34, font: fontFamily.semibold, weight: 600, fill: accentInk, anchor: 'middle' });
      y += 50;
    }
    y += 40;
  }

  const headSize = story ? 104 : id === 'price-card' ? 92 : 88;
  for (const line of wrap(input.headline, story ? 16 : 18, 3)) {
    y += headSize;
    s.push({ type: 'text', x: cx, y, text: line, size: headSize, font: heading, weight: 700, fill: ink, anchor: 'middle' });
    y += Math.round(headSize * 0.2);
  }

  if (input.price) {
    if (id === 'price-card') {
      y += 60;
      s.push({ type: 'rect', x: cx - 230, y, w: 460, h: 150, fill: input.accent, radius: 75 });
      s.push({ type: 'text', x: cx, y: y + 100, text: input.price, size: 72, font: fontFamily.semibold, weight: 600, fill: colors.text.onBrand, anchor: 'middle' });
      y += 150;
    } else {
      y += 110;
      s.push({ type: 'text', x: cx, y, text: input.price, size: 72, font: fontFamily.semibold, weight: 600, fill: accentInk, anchor: 'middle' });
    }
  }

  // Call to action as a pill near the bottom.
  const ctaY = H - (story ? 420 : 230);
  const ctaW = Math.min(W - 240, 120 + input.cta.length * 26);
  s.push({
    type: 'rect',
    x: cx - ctaW / 2,
    y: ctaY,
    w: ctaW,
    h: 110,
    fill: dark ? colors.surface.base : input.accent,
    radius: 55,
  });
  s.push({
    type: 'text',
    x: cx,
    y: ctaY + 72,
    text: input.cta,
    size: 44,
    font: fontFamily.medium,
    weight: 500,
    fill: dark ? input.accent : colors.text.onBrand,
    anchor: 'middle',
  });
  if (input.logo) {
    s.push({ type: 'text', x: cx, y: H - (story ? 230 : 90), text: input.businessName, size: 32, font: fontFamily.regular, weight: 400, fill: ink, anchor: 'middle' });
  }
  return { width: W, height: H, shapes: s };
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Font stacks for the SVG: the app's registered names first, then the real family names for other apps. */
function fontStack(font: string): string {
  const real = font.startsWith('LibreBaskerville') ? "'Libre Baskerville', Georgia, serif" : "Poppins, Arial, sans-serif";
  return `${font}, ${real}`;
}

export function toSvg(d: Design): string {
  const body = d.shapes
    .map((sh) => {
      if (sh.type === 'rect') {
        const stroke = sh.stroke ? ` stroke="${esc(sh.stroke)}" stroke-width="${sh.strokeWidth ?? 1}"` : '';
        const r = sh.radius ? ` rx="${sh.radius}" ry="${sh.radius}"` : '';
        return `<rect x="${sh.x}" y="${sh.y}" width="${sh.w}" height="${sh.h}" fill="${esc(sh.fill)}"${r}${stroke}/>`;
      }
      if (sh.type === 'image') {
        return `<image x="${sh.x}" y="${sh.y}" width="${sh.w}" height="${sh.h}" href="${esc(sh.href)}" preserveAspectRatio="xMidYMid meet"/>`;
      }
      return `<text x="${sh.x}" y="${sh.y}" font-family="${esc(fontStack(sh.font))}" font-size="${sh.size}" font-weight="${sh.weight}" fill="${esc(sh.fill)}" text-anchor="${sh.anchor}">${esc(sh.text)}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}" viewBox="0 0 ${d.width} ${d.height}">${body}</svg>`;
}

type Ctx2D = {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  beginPath(): void;
  roundRect(x: number, y: number, w: number, h: number, r: number): void;
  fill(): void;
  stroke(): void;
  fillText(t: string, x: number, y: number): void;
  drawImage(img: unknown, x: number, y: number, w: number, h: number): void;
};

/** Draws a design onto a 2D canvas context (web PNG export). Images must be loaded first. */
export function drawDesign(ctx: Ctx2D, d: Design, images: Record<string, { width: number; height: number }>) {
  for (const sh of d.shapes) {
    if (sh.type === 'rect') {
      ctx.beginPath();
      ctx.roundRect(sh.x, sh.y, sh.w, sh.h, sh.radius ?? 0);
      if (sh.fill !== 'none') {
        ctx.fillStyle = sh.fill;
        ctx.fill();
      }
      if (sh.stroke) {
        ctx.strokeStyle = sh.stroke;
        ctx.lineWidth = sh.strokeWidth ?? 1;
        ctx.stroke();
      }
    } else if (sh.type === 'text') {
      ctx.fillStyle = sh.fill;
      ctx.font = `${sh.weight} ${sh.size}px ${fontStack(sh.font)}`;
      ctx.textAlign = sh.anchor === 'middle' ? 'center' : 'left';
      ctx.fillText(sh.text, sh.x, sh.y);
    } else {
      const img = images[sh.href];
      if (!img) continue;
      // Fit inside the box, keeping the logo's proportions (like preserveAspectRatio meet).
      const scale = Math.min(sh.w / img.width, sh.h / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, sh.x + (sh.w - w) / 2, sh.y + (sh.h - h) / 2, w, h);
    }
  }
}

/** Short file name for a download: glow-studio-offer-dark.png */
export function designFileName(businessName: string, id: TemplateId, ext: 'png' | 'svg'): string {
  const base = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'design';
  return `${base}-${id}.${ext}`;
}

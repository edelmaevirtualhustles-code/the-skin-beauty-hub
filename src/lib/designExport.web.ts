import { type Design, drawDesign } from './designs';

export const canDownload = true;

function save(href: string, fileName: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = src;
  });
}

/** Draws the design at full size (for example 1080 x 1080) and downloads it as a PNG. */
export async function downloadPng(design: Design, fileName: string, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<void> {
  await document.fonts.ready;
  const images: Record<string, HTMLImageElement> = {};
  for (const sh of design.shapes) {
    if (sh.type === 'image' && !images[sh.href]) images[sh.href] = await loadImage(sh.href);
  }
  const canvas = document.createElement('canvas');
  canvas.width = design.width;
  canvas.height = design.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  drawDesign(ctx as unknown as Parameters<typeof drawDesign>[0], design, images);
  // A data: URL rather than a blob: URL, because the CSP allows data: images.
  save(type === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png'), fileName);
}

export function downloadSvg(svg: string, fileName: string): void {
  save(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, fileName);
}

/** Downloads plain text (for example a campaign kit) as a .txt file. */
export function downloadText(text: string, fileName: string): void {
  save(`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`, fileName);
}

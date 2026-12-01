import type { Design } from './designs';

/** Downloads are web-only for now; on iOS and Android the designs are shown for reference. */
export const canDownload = false;

export async function downloadPng(_design: Design, _fileName: string, _type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<void> {
  throw new Error('Downloads are available in the web app.');
}

export function downloadSvg(_svg: string, _fileName: string): void {
  throw new Error('Downloads are available in the web app.');
}

export function downloadText(_text: string, _fileName: string): void {
  throw new Error('Downloads are available in the web app.');
}

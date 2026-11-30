import type { SupabaseClient } from '@supabase/supabase-js';
import type { FontStyle } from '@/theme/theme';

export const LOGO_BUCKET = 'business-logos';
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Checks a picked image before upload. Returns an error message or null. */
export function validateLogo(file: { mimeType?: string | null; size?: number | null }): string | null {
  if (!file.mimeType || !(LOGO_TYPES as readonly string[]).includes(file.mimeType)) return 'Choose a PNG, JPG or WebP image.';
  if (file.size != null && file.size > LOGO_MAX_BYTES) return 'That image is over 2 MB. Choose a smaller file.';
  return null;
}

/** Storage path for a business logo. The first folder is the business id, which the storage policies check. */
export function logoPath(businessId: string, mimeType: string): string {
  return `${businessId}/logo-${Date.now()}.${EXT[mimeType] ?? 'png'}`;
}

/** Uploads a logo and records it on the business profile, removing the previous file. */
export async function uploadLogo(
  client: SupabaseClient,
  businessId: string,
  body: Blob | ArrayBuffer,
  mimeType: string,
  previousPath: string | null,
): Promise<string> {
  const path = logoPath(businessId, mimeType);
  const { error } = await client.storage.from(LOGO_BUCKET).upload(path, body, { contentType: mimeType, upsert: false });
  if (error) throw error;
  const { error: updateError } = await client.from('business_profile').update({ logo_path: path }).eq('business_id', businessId);
  if (updateError) {
    await client.storage.from(LOGO_BUCKET).remove([path]);
    throw updateError;
  }
  if (previousPath) await client.storage.from(LOGO_BUCKET).remove([previousPath]);
  return path;
}

export async function removeLogo(client: SupabaseClient, businessId: string, path: string): Promise<void> {
  const { error } = await client.from('business_profile').update({ logo_path: null }).eq('business_id', businessId);
  if (error) throw error;
  await client.storage.from(LOGO_BUCKET).remove([path]);
}

/** A short-lived URL for showing the private logo. */
export async function logoUrl(client: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await client.storage.from(LOGO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data.signedUrl;
}

export type BrandSettings = {
  font_style: FontStyle;
  address: string | null;
  business_number: string | null;
  tax_name: string;
  tax_rate: number;
  weekly_email: boolean;
  offers_injectables: boolean;
};

export function validateBrand(b: { tax_name: string; tax_rate: string; address: string; business_number: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!b.tax_name.trim()) e.tax_name = 'Add a name, like GST or VAT. Use "Tax" if you are not sure.';
  else if (b.tax_name.trim().length > 20) e.tax_name = 'Keep it under 20 characters.';
  const rate = Number(b.tax_rate.trim());
  if (b.tax_rate.trim() === '' || !Number.isFinite(rate) || rate < 0 || rate > 100) e.tax_rate = 'Enter a rate from 0 to 100, like 10.';
  if (b.address.length > 300) e.address = 'Keep the address under 300 characters.';
  if (b.business_number.length > 40) e.business_number = 'Keep it under 40 characters.';
  return e;
}

export async function saveBrand(client: SupabaseClient, businessId: string, b: BrandSettings): Promise<void> {
  const { error } = await client.from('business_profile').update(b).eq('business_id', businessId);
  if (error) throw error;
}

/** Fetches the private logo and returns it as a data: URL, so designs can embed it. */
export async function logoDataUrl(client: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await client.storage.from(LOGO_BUCKET).download(path);
  if (error || !data) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(data);
  });
}

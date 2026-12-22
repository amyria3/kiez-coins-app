// Zugang zum Speicher Cloudflare R2 für Videos (Migration 20261222000500_videos). Genutzt von `videos` (Hochladen,
// Abspielen) und `weiterposten` (Video an Instagram und Facebook als Adresse, an die übrigen als Datei).
import type { AwsClient } from 'npm:aws4fetch@1.0.20';

export type R2Config = { accessKeyId: string; secretAccessKey: string; base: string };

/** Zugangsdaten aus den Secrets, null solange Maria sie nicht eingetragen hat */
export function r2Config(): R2Config | null {
  const account = Deno.env.get('R2_ACCOUNT_ID');
  const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID');
  const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY');
  const bucket = Deno.env.get('R2_BUCKET') ?? 'kiezcoins-videos';
  if (!account || !accessKeyId || !secretAccessKey) return null;
  // Eimer mit Gerichtsstand EU haben eine eigene Adresse
  const endpoint = (Deno.env.get('R2_ENDPOINT') ?? `https://${account}.eu.r2.cloudflarestorage.com`).replace(/\/$/, '');
  return { accessKeyId, secretAccessKey, base: `${endpoint}/${bucket}` };
}

/** Vorab signierte Adresse (S3, Signatur in der Adresse) für eine Datei im Eimer */
export async function signedUrl(client: AwsClient, config: R2Config, key: string, method: 'GET' | 'PUT', seconds: number) {
  const path = key.split('/').map(encodeURIComponent).join('/');
  const request = await client.sign(new Request(`${config.base}/${path}?X-Amz-Expires=${seconds}`, { method }), {
    aws: { signQuery: true },
  });
  return request.url;
}

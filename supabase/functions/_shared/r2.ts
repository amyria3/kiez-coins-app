// Zugang zum Speicher Cloudflare R2 für Videos (Migration 20261222000600_videos). Genutzt von `videos` (Hochladen,
// Abspielen) und `weiterposten` (Reels auf Instagram und Facebook, 2026-12-23).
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

/**
 * Vorab signierte Adresse (S3, Signatur in der Adresse) für eine Datei im Eimer. Mit `bytes` (nur PUT) steht die Größe
 * in der Signatur (SignedHeaders content-length): R2 nimmt dann nur eine Datei genau dieser Größe an. aws4fetch lässt
 * content-length sonst aus, darum `allHeaders`.
 */
export async function signedUrl(
  client: AwsClient,
  config: R2Config,
  key: string,
  method: 'GET' | 'PUT',
  seconds: number,
  bytes?: number,
) {
  const path = key.split('/').map(encodeURIComponent).join('/');
  const url = `${config.base}/${path}?X-Amz-Expires=${seconds}`;
  if (bytes === undefined) return (await client.sign(url, { method, aws: { signQuery: true } })).url;
  const request = await client.sign(url, {
    method,
    headers: { 'content-length': String(bytes) },
    aws: { signQuery: true, allHeaders: true },
  });
  return request.url;
}

export type R2Object = { key: string; size: number; modified: number };

/** Dateien unter einem Ordner (ListObjectsV2), höchstens 1000; reicht für den Ordner einer Person in 7 Tagen */
export async function listFolder(client: AwsClient, config: R2Config, prefix: string): Promise<R2Object[]> {
  const res = await client.fetch(`${config.base}?list-type=2&max-keys=1000&prefix=${encodeURIComponent(prefix)}`);
  if (!res.ok) throw new Error(`r2 list ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(([, c]) => ({
    key: decodeXml(/<Key>([\s\S]*?)<\/Key>/.exec(c)?.[1] ?? ''),
    size: Number(/<Size>(\d+)<\/Size>/.exec(c)?.[1] ?? 0),
    modified: Date.parse(/<LastModified>([^<]+)<\/LastModified>/.exec(c)?.[1] ?? ''),
  }));
}

/** Größe einer Datei in Bytes, null wenn es sie nicht (mehr) gibt, undefined bei einer Störung (Größe unbekannt) */
export async function objectSize(client: AwsClient, config: R2Config, key: string): Promise<number | null | undefined> {
  const res = await client.fetch(`${config.base}/${key.split('/').map(encodeURIComponent).join('/')}`, { method: 'HEAD' });
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error('r2 head', res.status);
    return undefined;
  }
  return Number(res.headers.get('Content-Length') ?? 0);
}

export async function deleteObject(client: AwsClient, config: R2Config, key: string): Promise<void> {
  await client.fetch(`${config.base}/${key.split('/').map(encodeURIComponent).join('/')}`, { method: 'DELETE' });
}

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

import { Directory, File, Paths } from 'expo-file-system';

const IMAGE_DIRECTORY = 'item-images';
const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let chunk = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    chunk +=
      BASE64_ALPHABET[(triplet >> 18) & 63] +
      BASE64_ALPHABET[(triplet >> 12) & 63] +
      (i + 1 < bytes.length ? BASE64_ALPHABET[(triplet >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? BASE64_ALPHABET[triplet & 63] : '=');
    if (chunk.length >= 8192) {
      chunks.push(chunk);
      chunk = '';
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks.join('');
}

function safeImageExtension(uri: string): string {
  const extension = uri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  return extension && /^(jpg|jpeg|png|webp|heic|heif)$/.test(extension)
    ? extension === 'jpeg'
      ? 'jpg'
      : extension
    : 'jpg';
}

/**
 * Copies a camera/library image into the app's document directory so the item
 * photo survives cache cleanup. Returns the original URI if copying fails,
 * preserving the previous best-effort behavior on unusual devices.
 */
export function deletePersistedItemImage(uri: string): void {
  if (!uri || !uri.includes('/item-images/')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Image cleanup is best effort and must never block item deletion.
  }
}

export async function persistItemImage(sourceUri: string): Promise<string> {
  if (!sourceUri) return '';

  try {
    const imageDirectory = new Directory(Paths.document, IMAGE_DIRECTORY);
    imageDirectory.create({ intermediates: true, idempotent: true });

    const extension = safeImageExtension(sourceUri);
    const destination = new File(
      imageDirectory,
      `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extension}`
    );

    await new File(sourceUri).copy(destination);
    return destination.uri;
  } catch {
    return sourceUri;
  }
}

/**
 * Reads a locally persisted item photo into a base64 payload for JSON backups.
 * Returns null when the photo is missing, remote, or too large for a mobile
 * JSON restore; the original URI is still preserved in the backup.
 */
export async function encodeItemImageForBackup(
  uri: string,
  maxBytes = 4 * 1024 * 1024
): Promise<{ imageBase64: string; imageExtension: string } | null> {
  if (!uri) return null;
  try {
    const file = new File(uri);
    if (!file.exists) return null;
    if (typeof file.size === 'number' && file.size > maxBytes) return null;
    const buffer = await file.arrayBuffer();
    if (!buffer || buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
      return null;
    }
    return {
      imageBase64: bytesToBase64(new Uint8Array(buffer)),
      imageExtension: safeImageExtension(uri),
    };
  } catch {
    return null;
  }
}

export async function restorePersistedItemImage(
  imageBase64: string,
  imageExtension = 'jpg'
): Promise<string> {
  if (!imageBase64) return '';
  try {
    const imageDirectory = new Directory(Paths.document, IMAGE_DIRECTORY);
    imageDirectory.create({ intermediates: true, idempotent: true });
    const extension = safeImageExtension(`backup.${imageExtension}`);
    const destination = new File(
      imageDirectory,
      `item_restored_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extension}`
    );
    await destination.write(imageBase64, { encoding: 'base64' });
    return destination.uri;
  } catch {
    return '';
  }
}

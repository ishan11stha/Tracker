import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Speech output is opt-in. The flag is kept in module scope because the
 * Android notification handler is registered once at startup and has no
 * access to React state.
 *
 * expo-speech is resolved optionally: an older development build (or Expo Go
 * without the native module) must never crash at startup just because the
 * read-aloud feature is unavailable.
 */
interface SpeechVoice {
  identifier: string;
  name?: string;
  language?: string;
  quality?: string;
}

interface SpeechNativeModule {
  speak(id: string, text: string, options: Record<string, unknown>): void | Promise<void>;
  stop(): void | Promise<void>;
  isSpeaking?(): Promise<boolean>;
  isSpeakingAsync?(): Promise<boolean>;
  getVoices?(): Promise<SpeechVoice[]>;
  getAvailableVoicesAsync?(): Promise<SpeechVoice[]>;
}

export type AlertVoiceGender = 'female' | 'male';

let speechModule: SpeechNativeModule | null | undefined;
let speechEnabled = false;
let speechGender: AlertVoiceGender = 'female';
let availableVoices: SpeechVoice[] = [];
let selectedVoiceOffset = 0;
let preferredVoiceId: string | undefined;
let voiceLoadToken = 0;
let lastSpokenKey = '';
let lastSpokenAt = 0;

/**
 * Repeats of the same reminder are ignored for this short window. It is below
 * the 5s burst spacing so a 2x/3x alarm still reads each burst aloud.
 */
const DEDUPE_WINDOW_MS = 3000;
const MAX_SPEECH_LENGTH = 4000;

function getSpeechModule(): SpeechNativeModule | null {
  if (speechModule !== undefined) return speechModule;
  try {
    speechModule =
      requireOptionalNativeModule<SpeechNativeModule>('ExpoSpeech') ?? null;
  } catch {
    speechModule = null;
  }
  return speechModule;
}

function isUsableVoice(voice: SpeechVoice): boolean {
  return (
    Boolean(voice.identifier) &&
    /^en|^ne/i.test(voice.language || '') &&
    !/child|kid/i.test(`${voice.name || ''} ${voice.identifier}`)
  );
}

// Prefer modern, warmer offline Android neural voices and exclude common/legacy `sfg` monotone voices when alternatives exist.
const MODERN_VOICE_RE =
  /(?:^|[^a-z])(tpf|iog|iol|gba|gbc|gbg|ena|enc|afa|afc|fis|rjs)(?:$|[^a-z])/i;
const LEGACY_VOICE_RE = /(?:^|[^a-z])(sfg|default|standard)(?:$|[^a-z])/i;

function normalizeVoiceBaseKey(identifier: string): string {
  return identifier
    .toLowerCase()
    .replace(/#.*$/, '')
    .replace(/[_-](local|network|phone|multi|embedded)$/i, '')
    .replace(/[_-]v?\d+$/i, '')
    .trim();
}

function getRankedCandidateVoices(text: string): SpeechVoice[] {
  if (availableVoices.length === 0) return [];
  const wantsNepali = isDevanagari(text);
  const languageRank = (voice: SpeechVoice): number => {
    const language = (voice.language || '').toLowerCase();
    if (wantsNepali) {
      if (language.startsWith('ne-np')) return 0;
      if (language.startsWith('ne')) return 1;
      if (language.startsWith('en-in')) return 2;
      return 3;
    }
    if (language.startsWith('en-gb')) return 0;
    if (language.startsWith('en-us')) return 1;
    if (language.startsWith('en-au')) return 2;
    if (language.startsWith('en-in')) return 3;
    if (language.startsWith('en')) return 4;
    return 5;
  };
  const voiceRank = (voice: SpeechVoice): number => {
    const id = (voice.identifier || '').toLowerCase();
    const network = id.includes('-network') ? 1 : 0;
    const alias = /-language$/i.test(id) ? 1 : 0;
    const local = id.includes('-local') ? 0 : 1;
    const enhanced = voice.quality === 'Enhanced' ? 0 : 1;
    const modern = MODERN_VOICE_RE.test(id) ? 0 : LEGACY_VOICE_RE.test(id) ? 2 : 1;
    return (
      network * 100 +
      alias * 50 +
      languageRank(voice) * 12 +
      modern * 4 +
      local * 2 +
      enhanced
    );
  };

  const usable = availableVoices.filter(isUsableVoice);
  const preferredLanguage = wantsNepali ? /^ne/i : /^en/i;
  const languageMatched = usable.filter((voice) =>
    preferredLanguage.test(voice.language || '')
  );
  // VAULT is 100% offline-first: prefer on-device voices so switching works without internet.
  const offlineFirst = languageMatched.filter(
    (voice) => !(voice.identifier || '').toLowerCase().includes('-network')
  );
  const rawPool =
    offlineFirst.length > 0
      ? offlineFirst
      : languageMatched.length > 0
        ? languageMatched
        : usable;

  // Drop generic `*-language` aliases and legacy `sfg` common/monotone voices
  // whenever concrete expressive voices exist on the device.
  const concreteOnly = rawPool.filter(
    (voice) => !/-language$/i.test(voice.identifier || '')
  );
  const concreteBase = concreteOnly.length > 0 ? concreteOnly : rawPool;
  const nonLegacy = concreteBase.filter(
    (voice) => !LEGACY_VOICE_RE.test(voice.identifier || '')
  );
  const effectivePool = nonLegacy.length > 0 ? nonLegacy : concreteBase;

  // Deduplicate `#variant`, `-local`, `-phone`, matching `name`, and
  // identical short voice codes so Switch never cycles through clone voices.
  const sorted = [...effectivePool].sort((a, b) => voiceRank(a) - voiceRank(b));
  const seenKeys = new Set<string>();
  const seenNames = new Set<string>();
  const seenRegionCodes = new Set<string>();
  const regionCounts = new Map<number, number>();
  const deduped: SpeechVoice[] = [];
  for (const voice of sorted) {
    const id = voice.identifier || '';
    const key = normalizeVoiceBaseKey(id);
    if (!key || seenKeys.has(key)) continue;

    const normalizedName = (voice.name || '').trim().toLowerCase();
    if (normalizedName && normalizedName !== id.toLowerCase() && seenNames.has(normalizedName)) {
      continue;
    }

    const bucket = languageRank(voice);
    const shortCode = extractShortVoiceCode(id);
    const regionCodeKey = `${bucket}:${shortCode || key}`;
    if (seenRegionCodes.has(regionCodeKey)) continue;

    // Cap to at most 2 distinct voices per accent region so users don't step
    // through near-identical same-region engine clones.
    const countForRegion = regionCounts.get(bucket) || 0;
    if (countForRegion >= 2) continue;

    seenKeys.add(key);
    if (normalizedName) seenNames.add(normalizedName);
    seenRegionCodes.add(regionCodeKey);
    regionCounts.set(bucket, countForRegion + 1);
    deduped.push(voice);
  }

  // Interleave regions round-robin (British → US → Australian → Indian → …)
  // so every tap of Switch jumps to a clearly distinct accent/voice.
  const buckets = new Map<number, SpeechVoice[]>();
  for (const voice of deduped) {
    const bucketKey = languageRank(voice);
    const list = buckets.get(bucketKey);
    if (list) list.push(voice);
    else buckets.set(bucketKey, [voice]);
  }
  const orderedBuckets = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list);

  const interleaved: SpeechVoice[] = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const bucket of orderedBuckets) {
      if (round < bucket.length) {
        interleaved.push(bucket[round]);
        added = true;
      }
    }
    round += 1;
  }

  return interleaved;
}

function extractShortVoiceCode(identifier: string): string {
  const cleaned = normalizeVoiceBaseKey(identifier);
  const parts = cleaned.split(/[-_]/).filter(Boolean);
  const last = parts[parts.length - 1];
  if (last && last.length >= 2 && last.length <= 6 && !/^(en|ne|us|gb|au|in|np)$/i.test(last)) {
    return last.toUpperCase();
  }
  return '';
}

function formatVoiceLabel(voice: SpeechVoice | undefined, index: number, total: number): string {
  if (!voice) return 'Device default voice';
  const lang = (voice.language || '').toUpperCase();
  const region =
    lang === 'EN-GB'
      ? 'British'
      : lang === 'EN-US'
        ? 'US English'
        : lang === 'EN-AU'
          ? 'Australian'
          : lang === 'EN-IN'
            ? 'Indian English'
            : lang.startsWith('NE')
              ? 'Nepali'
              : lang || 'English';
  const code = extractShortVoiceCode(voice.identifier || '');
  const codePart = code ? ` ${code}` : '';
  const suffix = total > 1 ? ` · ${index + 1}/${total}` : '';
  return `${region}${codePart}${suffix}`;
}

function resolveActiveIndex(candidates: SpeechVoice[]): number {
  if (candidates.length === 0) return 0;
  if (preferredVoiceId) {
    const found = candidates.findIndex(
      (voice) => voice.identifier === preferredVoiceId
    );
    if (found >= 0) {
      selectedVoiceOffset = found;
      return found;
    }
  }
  return Math.abs(selectedVoiceOffset) % candidates.length;
}

export async function getActiveAlertVoiceLabel(
  sampleText = 'VAULT reminder.'
): Promise<string> {
  if (availableVoices.length === 0) {
    await refreshAvailableVoices();
  }
  const candidates = getRankedCandidateVoices(sampleText);
  if (candidates.length === 0) return 'Device default voice';
  const idx = resolveActiveIndex(candidates);
  return formatVoiceLabel(candidates[idx], idx, candidates.length);
}

function pickVoice(text: string): string | undefined {
  const candidates = getRankedCandidateVoices(text);
  if (candidates.length === 0) return undefined;
  const idx = resolveActiveIndex(candidates);
  return candidates[idx].identifier;
}

/** Switches to the next installed offline Android TTS voice and previews it aloud. */
export async function cycleAlertVoice(
  previewText: string
): Promise<{ label: string; voiceId?: string }> {
  const speech = getSpeechModule();
  if (!speech) return { label: 'Device default voice' };
  try {
    if (availableVoices.length === 0) {
      await refreshAvailableVoices();
    }
    const candidates = getRankedCandidateVoices(previewText);
    const currentIdx = resolveActiveIndex(candidates);
    const nextIdx =
      candidates.length > 1 ? (currentIdx + 1) % candidates.length : 0;
    selectedVoiceOffset = nextIdx;
    preferredVoiceId = candidates[nextIdx]?.identifier;
    await speech.stop();
    await speech.speak(
      String(Date.now()),
      previewText.slice(0, MAX_SPEECH_LENGTH),
      buildSpeechOptions(previewText)
    );
    return {
      label: formatVoiceLabel(candidates[nextIdx], nextIdx, candidates.length),
      voiceId: preferredVoiceId,
    };
  } catch {
    return { label: 'Device default voice' };
  }
}

/** Loads voices from Android's ExpoSpeech native module (`getVoices`). */
async function refreshAvailableVoices(): Promise<void> {
  const speech = getSpeechModule();
  const fetchVoices = speech?.getVoices ?? speech?.getAvailableVoicesAsync;
  if (!fetchVoices) return;
  const token = ++voiceLoadToken;
  try {
    const voices = await fetchVoices.call(speech);
    if (token === voiceLoadToken && Array.isArray(voices)) {
      availableVoices = voices;
    }
  } catch {
    // Some Android engines expose no voice list; default voice still works.
  }
}

export function configureAlertSpeech(
  enabled: boolean,
  _gender: AlertVoiceGender | undefined = 'female',
  voiceId?: string
): void {
  speechEnabled = Boolean(enabled);
  speechGender = 'female';
  if (voiceId !== undefined) {
    preferredVoiceId = voiceId || undefined;
  }

  if (!speechEnabled) {
    stopAlertSpeech();
    return;
  }
  if (availableVoices.length === 0) void refreshAvailableVoices();
}

export function isAlertSpeechEnabled(): boolean {
  return speechEnabled;
}

export function getAlertVoiceGender(): AlertVoiceGender {
  return speechGender;
}

export function getPreferredAlertVoiceId(): string | undefined {
  return preferredVoiceId;
}

function isDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

function buildSpeechOptions(text: string) {
  const voiceId = pickVoice(text);
  // ExpoSpeech Android passes `language` to Locale.Builder().setLanguage(it),
  // which only accepts a bare ISO language tag ("en", "ne") — region-specific
  // selection is applied right after via `voice`.
  return {
    language: isDevanagari(text) ? 'ne' : 'en',
    rate: 1.0,
    pitch: 1.06,
    ...(voiceId ? { voice: voiceId } : {}),
  };
}

/**
 * Speaks a reminder notification aloud. Returns false when speech is disabled,
 * unavailable on this build, the text is empty, or the same alert was just
 * spoken.
 */
export function speakAlert(
  title: string,
  body?: string,
  dedupeKey?: string
): boolean {
  if (!speechEnabled) return false;

  const text = [title, body]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join('. ');
  if (!text) return false;

  const key = dedupeKey || text;
  const now = Date.now();
  if (key === lastSpokenKey && now - lastSpokenAt < DEDUPE_WINDOW_MS) {
    return false;
  }

  const speech = getSpeechModule();
  if (!speech) return false;

  lastSpokenKey = key;
  lastSpokenAt = now;

  try {
    speech.stop();
    speech.speak(
      String(now),
      text.slice(0, MAX_SPEECH_LENGTH),
      buildSpeechOptions(text)
    );
    return true;
  } catch {
    return false;
  }
}

/** Speaks arbitrary text, used by the Settings preview button. */
export async function previewAlertSpeech(
  text: string,
  _gender: AlertVoiceGender = 'female'
): Promise<void> {
  const speech = getSpeechModule();
  if (!speech) return;
  try {
    if (availableVoices.length === 0) {
      await refreshAvailableVoices();
    }
    await speech.stop();
    await speech.speak(
      String(Date.now()),
      text.slice(0, MAX_SPEECH_LENGTH),
      buildSpeechOptions(text)
    );
  } catch {
    // Device without a text-to-speech engine: nothing else to do.
  }
}

export function stopAlertSpeech(): void {
  const speech = getSpeechModule();
  if (!speech) return;
  try {
    speech.stop();
  } catch {
    // Ignore: speech already stopped or unavailable.
  }
}

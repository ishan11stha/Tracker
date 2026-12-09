import * as Crypto from 'expo-crypto';

const PIN_HASH_ITERATIONS = 50;

/**
 * PIN hashing is deliberately iterated. A 4-digit PIN can always be brute-forced
 * offline, so this is defense-in-depth for the local lock screen, not database
 * encryption. The real protection remains Android app sandboxing + device lock.
 */
export function createPinSalt(): string {
  return `v1$${PIN_HASH_ITERATIONS}$${Crypto.randomUUID()}`;
}

function parseSalt(salt: string): { iterations: number; value: string } {
  const parts = salt.split('$');
  if (parts.length === 3 && parts[0] === 'v1') {
    const iterations = Number(parts[1]);
    if (Number.isFinite(iterations) && iterations > 0) {
      return { iterations, value: parts[2] };
    }
  }
  return { iterations: PIN_HASH_ITERATIONS, value: salt };
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const parsed = parseSalt(salt);
  let value = `vault-pin:${parsed.value}:${pin}`;
  for (let i = 0; i < parsed.iterations; i++) {
    value = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      value
    );
  }
  return value;
}

export async function verifyPin(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (!/^\d{4}$/.test(pin) || !salt || !expectedHash) return false;
  const actual = await hashPin(pin, salt);
  return constantTimeEqual(actual, expectedHash);
}

export function constantTimeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

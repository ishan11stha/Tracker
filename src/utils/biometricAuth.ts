import { requireOptionalNativeModule } from 'expo-modules-core';

interface LocalAuthNativeModule {
  hasHardwareAsync?: () => Promise<boolean>;
  isEnrolledAsync?: () => Promise<boolean>;
  authenticateAsync?: (options: {
    promptMessage?: string;
    cancelLabel?: string;
    disableDeviceFallback?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
}

let cachedModule: LocalAuthNativeModule | null | undefined;

function getLocalAuthModule(): LocalAuthNativeModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    cachedModule =
      requireOptionalNativeModule<LocalAuthNativeModule>(
        'ExpoLocalAuthentication'
      ) ?? null;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

/**
 * Returns true when the Android device has biometric hardware (fingerprint or
 * face unlock) and at least one credential enrolled. Always returns false
 * safely if the native module is absent.
 */
export async function isBiometricAvailable(): Promise<boolean> {
  const mod = getLocalAuthModule();
  if (!mod?.hasHardwareAsync || !mod?.isEnrolledAsync) return false;
  try {
    const [hasHardware, enrolled] = await Promise.all([
      mod.hasHardwareAsync(),
      mod.isEnrolledAsync(),
    ]);
    return Boolean(hasHardware && enrolled);
  } catch {
    return false;
  }
}

/**
 * Prompts the Android system biometric dialog (fingerprint / face).
 * Returns true only when authentication succeeds.
 */
export async function promptBiometricUnlock(
  promptMessage = 'Unlock VAULT'
): Promise<boolean> {
  const mod = getLocalAuthModule();
  if (!mod?.authenticateAsync) return false;
  try {
    const result = await mod.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      disableDeviceFallback: false,
    });
    return Boolean(result?.success);
  } catch {
    return false;
  }
}

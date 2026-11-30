export const BIOMETRIC_CARD_DISMISS_STORAGE_PREFIX = "aletheia_biometric_card_dismissed:";
export const BIOMETRIC_CARD_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export type BiometricReenableCardInput = {
  signedIn: boolean;
  nativeSupported: boolean;
  deviceAvailable: boolean;
  deviceEnabled: boolean;
  accountUsedLock: boolean | null;
  remindersCardVisible: boolean;
  dismissedAt: string | null;
  now: number;
};

/**
 * Biometric lock lives in device storage, which a reinstall wipes. The account
 * remembers that the person relied on it, so a fresh install can offer to turn
 * it back on. It waits for the reminders card so only one setup card shows at a time.
 */
export function shouldShowBiometricReenableCard(input: BiometricReenableCardInput) {
  if (!input.signedIn || !input.nativeSupported) return false;
  if (!input.deviceAvailable || input.deviceEnabled) return false;
  if (input.accountUsedLock !== true) return false;
  if (input.remindersCardVisible) return false;
  if (input.dismissedAt) {
    const dismissedAt = Date.parse(input.dismissedAt);
    if (Number.isFinite(dismissedAt) && input.now - dismissedAt < BIOMETRIC_CARD_SNOOZE_MS) return false;
  }
  return true;
}

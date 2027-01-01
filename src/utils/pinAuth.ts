export const PIN_STORAGE_KEY = 'kavling_rmd_pin_config';
export const PIN_LOCKOUT_STORAGE_KEY = 'kavling_rmd_pin_lockout';

export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 8;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

export interface StoredPinConfig {
  salt: string;
  hash: string;
  pinLength: number;
  isDefault: boolean;
  updatedAt: string;
}

export interface PinLockoutState {
  failedAttempts: number;
  lockoutUntil: number | null; // epoch ms
}

/**
 * Default verifier stored as salted SHA-256 digest so plaintext PIN is not
 * persisted in client storage or rendered in the UI.
 */
export const DEFAULT_PIN_CONFIG: StoredPinConfig = {
  salt: 'krmd-default-v1-salt-9a3f7c2e',
  hash: '226ac5d98f5fb59c48fbff78ddb8906c27436b51f6e2c3456ab3325aa74d6673',
  pinLength: 8,
  isDefault: true,
  updatedAt: '2026-12-19T00:00:00.000Z',
};

export function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH);
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d+$/.test(pin) && pin.length >= MIN_PIN_LENGTH && pin.length <= MAX_PIN_LENGTH;
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Crypto API tidak tersedia untuk membuat salt keamanan.');
  }
  return bytesToHex(bytes);
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API tidak tersedia di perangkat ini.');
  }
  const encoded = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export function loadStoredPinConfig(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): StoredPinConfig {
  if (!storage) return DEFAULT_PIN_CONFIG;
  try {
    const raw = storage.getItem(PIN_STORAGE_KEY);
    if (!raw) return DEFAULT_PIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StoredPinConfig>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 8 &&
      typeof parsed.hash === 'string' &&
      /^[a-f0-9]{64}$/i.test(parsed.hash) &&
      typeof parsed.pinLength === 'number' &&
      parsed.pinLength >= MIN_PIN_LENGTH &&
      parsed.pinLength <= MAX_PIN_LENGTH
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash.toLowerCase(),
        pinLength: Math.floor(parsed.pinLength),
        isDefault: Boolean(parsed.isDefault),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return DEFAULT_PIN_CONFIG;
  } catch {
    return DEFAULT_PIN_CONFIG;
  }
}

export function saveStoredPinConfig(
  config: StoredPinConfig,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(PIN_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export async function createPinConfig(
  newPin: string,
  salt: string = generateSaltHex(16),
): Promise<StoredPinConfig> {
  if (!isValidPinFormat(newPin)) {
    throw new Error(`PIN harus berupa ${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} digit angka.`);
  }
  const hash = await hashPinWithSalt(newPin, salt);
  return {
    salt,
    hash,
    pinLength: newPin.length,
    isDefault: false,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyPinAgainstConfig(
  candidatePin: string,
  config: StoredPinConfig,
): Promise<boolean> {
  if (!isValidPinFormat(candidatePin)) return false;
  const computed = await hashPinWithSalt(candidatePin, config.salt);
  return timingSafeEqualHex(computed, config.hash.toLowerCase());
}

export function validatePinChangeInput(params: {
  currentPin: string;
  newPin: string;
  confirmPin: string;
}): string | null {
  if (!params.currentPin) {
    return 'PIN saat ini wajib diisi.';
  }
  if (!isValidPinFormat(params.newPin)) {
    return `PIN baru harus berupa ${MIN_PIN_LENGTH} sampai ${MAX_PIN_LENGTH} digit angka.`;
  }
  if (params.newPin !== params.confirmPin) {
    return 'Konfirmasi PIN baru tidak cocok.';
  }
  if (params.newPin === params.currentPin) {
    return 'PIN baru harus berbeda dari PIN saat ini.';
  }
  return null;
}

export function loadPinLockoutState(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs: number = Date.now(),
): PinLockoutState {
  if (!storage) return { failedAttempts: 0, lockoutUntil: null };
  try {
    const raw = storage.getItem(PIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockoutUntil: null };
    const parsed = JSON.parse(raw) as Partial<PinLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && parsed.failedAttempts > 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    const lockoutUntil =
      typeof parsed.lockoutUntil === 'number' && parsed.lockoutUntil > nowMs
        ? parsed.lockoutUntil
        : null;
    if (parsed.lockoutUntil && !lockoutUntil) {
      return { failedAttempts: 0, lockoutUntil: null };
    }
    return { failedAttempts, lockoutUntil };
  } catch {
    return { failedAttempts: 0, lockoutUntil: null };
  }
}

export function savePinLockoutState(
  state: PinLockoutState,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  try {
    if (state.failedAttempts === 0 && state.lockoutUntil === null) {
      storage.removeItem(PIN_LOCKOUT_STORAGE_KEY);
    } else {
      storage.setItem(PIN_LOCKOUT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage errors
  }
}

export function recordFailedPinAttempt(
  prev: PinLockoutState,
  nowMs: number = Date.now(),
): PinLockoutState {
  const nextAttempts = prev.failedAttempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      failedAttempts: nextAttempts,
      lockoutUntil: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockoutUntil: null,
  };
}

export function getLockoutRemainingSeconds(
  lockoutUntil: number | null,
  nowMs: number = Date.now(),
): number {
  if (!lockoutUntil || lockoutUntil <= nowMs) return 0;
  return Math.ceil((lockoutUntil - nowMs) / 1000);
}

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PIN_CONFIG,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  PIN_LOCKOUT_STORAGE_KEY,
  PIN_STORAGE_KEY,
  createPinConfig,
  getLockoutRemainingSeconds,
  loadPinLockoutState,
  loadStoredPinConfig,
  recordFailedPinAttempt,
  sanitizePinInput,
  savePinLockoutState,
  saveStoredPinConfig,
  timingSafeEqualHex,
  validatePinChangeInput,
  verifyPinAgainstConfig,
} from './pinAuth.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('default PIN config verifies 87654321 and rejects wrong inputs', async () => {
  assert.equal(DEFAULT_PIN_CONFIG.pinLength, 8);
  assert.equal(DEFAULT_PIN_CONFIG.isDefault, true);
  assert.equal(await verifyPinAgainstConfig('87654321', DEFAULT_PIN_CONFIG), true);
  assert.equal(await verifyPinAgainstConfig('12345678', DEFAULT_PIN_CONFIG), false);
  assert.equal(await verifyPinAgainstConfig('8765432', DEFAULT_PIN_CONFIG), false);
  assert.equal(await verifyPinAgainstConfig('abcdefgh', DEFAULT_PIN_CONFIG), false);
});

test('createPinConfig hashes custom PIN with salt and supports 4-8 digit lengths', async () => {
  const cfg6 = await createPinConfig('246810');
  assert.equal(cfg6.pinLength, 6);
  assert.equal(cfg6.isDefault, false);
  assert.equal(await verifyPinAgainstConfig('246810', cfg6), true);
  assert.equal(await verifyPinAgainstConfig('87654321', cfg6), false);

  const storage = createMemoryStorage();
  saveStoredPinConfig(cfg6, storage);
  const loaded = loadStoredPinConfig(storage);
  assert.deepEqual(loaded, cfg6);
  assert.equal(storage.getItem(PIN_STORAGE_KEY)?.includes('246810'), false);
});

test('validatePinChangeInput enforces format, confirmation, and non-identical PIN', () => {
  assert.ok(validatePinChangeInput({ currentPin: '', newPin: '123456', confirmPin: '123456' }));
  assert.ok(
    validatePinChangeInput({ currentPin: '87654321', newPin: '123', confirmPin: '123' }),
  );
  assert.ok(
    validatePinChangeInput({ currentPin: '87654321', newPin: '123456789', confirmPin: '123456789' }),
  );
  assert.ok(
    validatePinChangeInput({ currentPin: '87654321', newPin: '123456', confirmPin: '654321' }),
  );
  assert.ok(
    validatePinChangeInput({ currentPin: '87654321', newPin: '87654321', confirmPin: '87654321' }),
  );
  assert.equal(
    validatePinChangeInput({ currentPin: '87654321', newPin: '135790', confirmPin: '135790' }),
    null,
  );
});

test('sanitizePinInput strips non-digits and enforces max 8 digits', () => {
  assert.equal(sanitizePinInput('12a3b-45 67899'), '12345678');
});

test('timingSafeEqualHex matches only equal-length identical strings', () => {
  assert.equal(timingSafeEqualHex('abcd', 'abcd'), true);
  assert.equal(timingSafeEqualHex('abcd', 'abce'), false);
  assert.equal(timingSafeEqualHex('abcd', 'abc'), false);
  assert.equal(timingSafeEqualHex('', ''), false);
});

test('lockout triggers after 5 failed attempts and clears after expiration', () => {
  const storage = createMemoryStorage();
  const t0 = 1_000_000;
  let state = { failedAttempts: 0, lockoutUntil: null as number | null };

  for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
    state = recordFailedPinAttempt(state, t0);
    assert.equal(state.failedAttempts, i);
    assert.equal(state.lockoutUntil, null);
  }

  state = recordFailedPinAttempt(state, t0);
  assert.equal(state.failedAttempts, MAX_FAILED_ATTEMPTS);
  assert.equal(state.lockoutUntil, t0 + LOCKOUT_DURATION_MS);
  assert.equal(getLockoutRemainingSeconds(state.lockoutUntil, t0 + 10_000), 20);

  savePinLockoutState(state, storage);
  assert.ok(storage.getItem(PIN_LOCKOUT_STORAGE_KEY));

  // While still locked
  assert.equal(loadPinLockoutState(storage, t0 + 5_000).lockoutUntil, t0 + LOCKOUT_DURATION_MS);
  // After expiry
  assert.deepEqual(loadPinLockoutState(storage, t0 + LOCKOUT_DURATION_MS + 100), {
    failedAttempts: 0,
    lockoutUntil: null,
  });
});

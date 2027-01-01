import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Delete,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { ORG_LOGO_COMPACT_URL } from '../data/seedData';
import {
  MAX_FAILED_ATTEMPTS,
  getLockoutRemainingSeconds,
  loadPinLockoutState,
  recordFailedPinAttempt,
  savePinLockoutState,
  verifyPinAgainstConfig,
  type PinLockoutState,
  type StoredPinConfig,
} from '../utils/pinAuth';
import {
  SPRING_GENTLE,
  SPRING_MORPH,
  SPRING_SNAPPY,
  staggerItemVariants,
} from './MotionPrimitives';

interface PinLockScreenProps {
  pinConfig: StoredPinConfig;
  onUnlock: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

const keypadContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.022,
      delayChildren: 0.01,
    },
  },
};

export function PinLockScreen({ pinConfig, onUnlock }: PinLockScreenProps) {
  const prefersReduced = useReducedMotion();
  const [entered, setEntered] = useState<string>('');
  const [showDigits, setShowDigits] = useState<boolean>(false);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'error' | 'success'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState<number>(0);
  const [lockoutState, setLockoutState] = useState<PinLockoutState>(() => loadPinLockoutState());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getLockoutRemainingSeconds(loadPinLockoutState().lockoutUntil),
  );

  const verifyingRef = useRef(false);
  const pinLength = pinConfig.pinLength;
  const isLockedOut = remainingSeconds > 0;

  // Countdown timer when temporarily locked out
  useEffect(() => {
    if (!lockoutState.lockoutUntil) {
      setRemainingSeconds(0);
      return;
    }

    const tick = () => {
      const rem = getLockoutRemainingSeconds(lockoutState.lockoutUntil);
      setRemainingSeconds(rem);
      if (rem <= 0) {
        const cleared: PinLockoutState = { failedAttempts: 0, lockoutUntil: null };
        setLockoutState(cleared);
        savePinLockoutState(cleared);
        setErrorMessage(null);
        setStatus('idle');
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [lockoutState.lockoutUntil]);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (verifyingRef.current || status === 'success' || isLockedOut) return;
      if (candidate.length !== pinLength) return;

      verifyingRef.current = true;
      setStatus('verifying');
      setErrorMessage(null);

      try {
        const ok = await verifyPinAgainstConfig(candidate, pinConfig);
        if (ok) {
          const cleared: PinLockoutState = { failedAttempts: 0, lockoutUntil: null };
          setLockoutState(cleared);
          savePinLockoutState(cleared);
          setStatus('success');
          window.setTimeout(() => {
            onUnlock();
          }, prefersReduced ? 120 : 380);
          return;
        }

        const nextLockout = recordFailedPinAttempt(lockoutState);
        setLockoutState(nextLockout);
        savePinLockoutState(nextLockout);
        setShakeCount((c) => c + 1);
        setStatus('error');

        if (nextLockout.lockoutUntil) {
          const rem = getLockoutRemainingSeconds(nextLockout.lockoutUntil);
          setRemainingSeconds(rem);
          setErrorMessage(`Terlalu banyak percobaan salah. Tunggu ${rem} detik.`);
        } else {
          const left = Math.max(0, MAX_FAILED_ATTEMPTS - nextLockout.failedAttempts);
          setErrorMessage(`PIN salah. Sisa ${left} percobaan sebelum jeda keamanan.`);
        }

        window.setTimeout(() => {
          setEntered('');
          setStatus((curr) => (curr === 'error' ? 'idle' : curr));
        }, prefersReduced ? 220 : 420);
      } catch {
        setStatus('error');
        setErrorMessage('Gagal memverifikasi PIN di browser ini.');
        setEntered('');
      } finally {
        verifyingRef.current = false;
      }
    },
    [isLockedOut, lockoutState, onUnlock, pinConfig, pinLength, prefersReduced, status],
  );

  const handleAppendDigit = useCallback(
    (digit: string) => {
      if (isLockedOut || status === 'success' || status === 'verifying' || status === 'error') {
        return;
      }
      setErrorMessage(null);
      setEntered((prev) => {
        if (prev.length >= pinLength) return prev;
        const next = prev + digit;
        if (next.length === pinLength) {
          window.setTimeout(() => {
            void submitPin(next);
          }, prefersReduced ? 0 : 90);
        }
        return next;
      });
    },
    [isLockedOut, pinLength, prefersReduced, status, submitPin],
  );

  const handleBackspace = useCallback(() => {
    if (isLockedOut || status === 'success' || status === 'verifying') return;
    setErrorMessage(null);
    setStatus('idle');
    setEntered((prev) => prev.slice(0, -1));
  }, [isLockedOut, status]);

  const handleClear = useCallback(() => {
    if (isLockedOut || status === 'success' || status === 'verifying') return;
    setErrorMessage(null);
    setStatus('idle');
    setEntered('');
  }, [isLockedOut, status]);

  // Full physical keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleAppendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' || e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && entered.length === pinLength) {
        e.preventDefault();
        void submitPin(entered);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entered, handleAppendDigit, handleBackspace, handleClear, pinLength, submitPin]);

  const dotArray = Array.from({ length: pinLength }, (_, i) => i);

  return (
    <motion.div
      key="pin-lock-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: prefersReduced ? 1 : 0.985,
        transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-50 bg-[#FFFFFF] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Kunci Keamanan PIN Kavling-RMD"
    >
      {/* Ambient soft pastel orbs matching Kavling-RMD's 4 KPI colors */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { x: [0, 18, -8, 0], y: [0, -14, 10, 0] }
          }
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#F5C7CA]/45 blur-3xl"
        />
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { x: [0, -16, 12, 0], y: [0, 18, -10, 0] }
          }
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#C9F2DE]/50 blur-3xl"
        />
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { x: [0, 12, -14, 0], y: [0, 12, -12, 0] }
          }
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/4 right-10 w-64 h-64 rounded-full bg-[#DCD7FC]/40 blur-3xl"
        />
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { x: [0, -12, 10, 0], y: [0, -16, 8, 0] }
          }
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-1/4 left-12 w-56 h-56 rounded-full bg-[#FAD8B8]/40 blur-3xl"
        />
      </div>

      {/* Main PIN Card */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.96 }}
        transition={SPRING_MORPH}
        className="relative w-full max-w-[392px] bg-[#FAF7F4]/95 backdrop-blur-md border border-[#ECE4DC] rounded-[32px] p-6 sm:p-7 shadow-[0_24px_60px_-24px_rgba(20,20,22,0.16)] my-auto"
      >
        {/* Header & Morphing Logo / Status Emblem */}
        <div className="flex flex-col items-center text-center">
          <motion.div
            layout
            transition={SPRING_MORPH}
            className={`relative w-16 h-16 rounded-full flex items-center justify-center mb-4 border transition-colors ${
              status === 'success'
                ? 'bg-[#C9F2DE] border-[#9ADEC0]'
                : status === 'error'
                  ? 'bg-[#F5C7CA] border-[#E7A2A7]'
                  : 'bg-white border-[#ECE4DC]'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {status === 'success' ? (
                <motion.span
                  key="unlock-check"
                  initial={{ scale: 0.4, opacity: 0, rotate: -20 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="text-[#141416]"
                >
                  <Check className="w-7 h-7 stroke-[2.5]" />
                </motion.span>
              ) : (
                <motion.img
                  key="yayasan-seal"
                  src={ORG_LOGO_COMPACT_URL}
                  alt="Logo Yayasan Raudhotul Jannatul Makwa"
                  referrerPolicy="no-referrer"
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.85, opacity: 0 }}
                  transition={SPRING_GENTLE}
                  className="w-12 h-12 object-contain"
                />
              )}
            </AnimatePresence>
            {status !== 'success' && (
              <span
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#141416] text-white flex items-center justify-center shadow-sm"
                aria-hidden="true"
              >
                <Lock className="w-3 h-3" />
              </span>
            )}
          </motion.div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={status === 'success' ? 'hdr-success' : 'hdr-default'}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.16 }}
            >
              <h1 className="text-[24px] font-normal tracking-[-0.03em] text-[#141416] leading-tight">
                {status === 'success' ? 'Akses Terbuka' : 'Masukkan PIN'}
              </h1>
              <p className="text-xs text-[#6B6661] mt-1">
                {status === 'success'
                  ? 'Membuka dashboard Kavling-RMD...'
                  : 'Kavling-RMD · Yayasan Raudhotul Jannatul Makwa'}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Dynamic PIN Dot / Digit Row with Spring Pop & Error Shake */}
        <div className="mt-6 mb-2 flex flex-col items-center">
          <motion.div
            key={shakeCount}
            animate={
              shakeCount > 0 && status === 'error' && !prefersReduced
                ? { x: [0, -11, 11, -8, 8, -4, 4, 0] }
                : { x: 0 }
            }
            transition={{ duration: 0.36, ease: 'easeInOut' }}
            className="flex items-center justify-center gap-2 min-h-[40px]"
            aria-label={`Indikator PIN ${entered.length} dari ${pinLength} digit`}
          >
            {dotArray.map((idx) => {
              const char = entered[idx];
              const isFilled = char !== undefined;
              const isRevealedDigit = showDigits && isFilled;

              let dotBg = '#E3DBD2';
              let dotBorder = '#D4C9BE';
              if (status === 'success') {
                dotBg = isRevealedDigit ? '#C9F2DE' : '#1F6F4A';
                dotBorder = '#1F6F4A';
              } else if (status === 'error' && isFilled) {
                dotBg = isRevealedDigit ? '#FEE4E2' : '#B42318';
                dotBorder = '#B42318';
              } else if (isFilled) {
                dotBg = isRevealedDigit ? '#FFFFFF' : '#141416';
                dotBorder = '#141416';
              }

              const targetScale =
                status === 'success'
                  ? prefersReduced
                    ? 1
                    : [1, 1.18, 1]
                  : isFilled
                    ? prefersReduced
                      ? 1
                      : [1, 1.24, 1]
                    : 1;

              return (
                <motion.div
                  key={idx}
                  layout
                  initial={false}
                  animate={{
                    backgroundColor: dotBg,
                    borderColor: dotBorder,
                    scale: targetScale,
                  }}
                  transition={{
                    layout: SPRING_SNAPPY,
                    backgroundColor: { duration: 0.16 },
                    borderColor: { duration: 0.16 },
                    scale: Array.isArray(targetScale)
                      ? { type: 'tween', duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                      : SPRING_SNAPPY,
                  }}
                  className={
                    isRevealedDigit
                      ? `w-8 h-9 rounded-xl border text-sm font-mono font-semibold flex items-center justify-center shadow-xs ${
                          status === 'error'
                            ? 'text-[#B42318]'
                            : status === 'success'
                              ? 'text-[#14532D]'
                              : 'text-[#141416]'
                        }`
                      : `rounded-full border ${isFilled ? 'w-3.5 h-3.5' : 'w-3 h-3'}`
                  }
                >
                  {isRevealedDigit ? char : null}
                </motion.div>
              );
            })}
          </motion.div>

          {/* Subtle helper / peek toggle */}
          <div className="mt-2.5 flex items-center justify-center gap-3 min-h-[24px]">
            <span className="text-[11px] font-medium text-[#8E8780]">
              {pinLength} digit angka
            </span>
            <button
              type="button"
              onClick={() => setShowDigits((prev) => !prev)}
              aria-label={showDigits ? 'Sembunyikan digit PIN' : 'Tampilkan digit PIN'}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#544F4A] hover:text-[#141416] px-1.5 py-0.5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]"
            >
              {showDigits ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Sembunyikan</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Lihat</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Animated Error / Lockout Feedback Slot */}
        <div className="min-h-[34px] mb-3 flex items-center justify-center">
          <AnimatePresence mode="wait">
            {isLockedOut ? (
              <motion.div
                key="lockout-banner"
                initial={{ opacity: 0, y: -4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={SPRING_GENTLE}
                role="alert"
                className="w-full py-1.5 px-3 rounded-full bg-[#F5C7CA] text-[#7A1B20] text-[11px] font-semibold flex items-center justify-center gap-1.5"
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Terkunci sementara · Coba lagi dalam {remainingSeconds} dtk</span>
              </motion.div>
            ) : errorMessage ? (
              <motion.p
                key={errorMessage}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                role="alert"
                className="text-[11px] font-medium text-[#B42318] text-center"
              >
                {errorMessage}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Tactile Staggered Numeric Keypad */}
        <motion.div
          variants={keypadContainerVariants}
          initial="hidden"
          animate="visible"
          className={`grid grid-cols-3 gap-2.5 sm:gap-3 transition-opacity ${
            isLockedOut ? 'opacity-45 pointer-events-none' : ''
          }`}
          aria-label="Tombol angka PIN"
        >
          {KEYPAD_DIGITS.map((digit) => (
            <motion.button
              key={digit}
              type="button"
              variants={staggerItemVariants}
              whileHover={{ scale: 1.03, backgroundColor: '#FFFFFF' }}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SNAPPY}
              disabled={isLockedOut || status === 'success'}
              onClick={() => handleAppendDigit(digit)}
              aria-label={`Angka ${digit}`}
              className="h-14 sm:h-[58px] rounded-[20px] bg-white/90 border border-[#ECE4DC] hover:border-[#D6CBC0] text-xl font-semibold text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.03)] select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]"
            >
              {digit}
            </motion.button>
          ))}

          {/* Clear button */}
          <motion.button
            type="button"
            variants={staggerItemVariants}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            disabled={isLockedOut || status === 'success' || entered.length === 0}
            onClick={handleClear}
            aria-label="Hapus semua digit"
            className="h-14 sm:h-[58px] rounded-[20px] bg-[#F1EAE3] hover:bg-[#E7DDD3] disabled:opacity-45 text-xs font-semibold text-[#544F4A] select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]"
          >
            Hapus
          </motion.button>

          {/* Zero button */}
          <motion.button
            type="button"
            variants={staggerItemVariants}
            whileHover={{ scale: 1.03, backgroundColor: '#FFFFFF' }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            disabled={isLockedOut || status === 'success'}
            onClick={() => handleAppendDigit('0')}
            aria-label="Angka 0"
            className="h-14 sm:h-[58px] rounded-[20px] bg-white/90 border border-[#ECE4DC] hover:border-[#D6CBC0] text-xl font-semibold text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.03)] select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]"
          >
            0
          </motion.button>

          {/* Backspace button */}
          <motion.button
            type="button"
            variants={staggerItemVariants}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            disabled={isLockedOut || status === 'success' || entered.length === 0}
            onClick={handleBackspace}
            aria-label="Hapus satu digit"
            className="h-14 sm:h-[58px] rounded-[20px] bg-[#F1EAE3] hover:bg-[#E7DDD3] disabled:opacity-45 text-[#141416] select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]"
          >
            <Delete className="w-5 h-5" />
          </motion.button>
        </motion.div>

        <p className="mt-5 text-center text-[11px] text-[#8E8780]">
          Anda juga dapat mengetik angka melalui keyboard. Ubah PIN kapan saja di Pengaturan.
        </p>
      </motion.div>
    </motion.div>
  );
}

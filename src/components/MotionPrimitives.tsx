import { useEffect, useRef, useState } from 'react';
import {
  animate,
  useReducedMotion,
  type Transition,
  type Variants,
} from 'motion/react';

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 32,
  mass: 0.75,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 28,
  mass: 0.85,
};

export const SPRING_MORPH: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 30,
  mass: 0.8,
};

export const PAGE_TRANSITION: Transition = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1],
};

export const staggerContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.02,
    },
  },
};

export const staggerFastContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING_GENTLE,
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.985,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

interface RollingNumberProps {
  value: number;
  formatter: (val: number) => string;
  className?: string;
  duration?: number;
  rollOnMount?: boolean;
}

/**
 * Smooth spring-eased rolling number counter for Rupiah totals, percentages, and counts.
 * Immediately snaps to the target value when Reduce Motion is enabled.
 */
export function RollingNumber({
  value,
  formatter,
  className,
  duration = 0.55,
  rollOnMount = true,
}: RollingNumberProps) {
  const prefersReduced = useReducedMotion();
  const initialStart = rollOnMount && !prefersReduced ? value * 0.82 : value;
  const [displayValue, setDisplayValue] = useState<number>(initialStart);
  const currentRef = useRef<number>(initialStart);

  useEffect(() => {
    if (prefersReduced) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = currentRef.current;
    if (from === value) return;

    const controls = animate(from, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        currentRef.current = latest;
        setDisplayValue(latest);
      },
      onComplete: () => {
        currentRef.current = value;
        setDisplayValue(value);
      },
    });

    return () => controls.stop();
  }, [value, duration, prefersReduced]);

  return <span className={className}>{formatter(displayValue)}</span>;
}

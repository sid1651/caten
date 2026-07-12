import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { PlayerColor, ResourceType } from '@catan/shared';
import { PLAYER_COLOR_HEX } from '../../three/palette';
import { useToasts } from '../../stores/toastStore';

export function Modal({
  open,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  wide?: boolean;
}): JSX.Element {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            className="absolute inset-0 bg-night-950/70 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className={`glass relative max-h-[86vh] w-full overflow-y-auto rounded-2xl p-6 scrollbar-thin ${
              wide ? 'max-w-2xl' : 'max-w-md'
            }`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ColorDot({ color, size = 14 }: { color: PlayerColor; size?: number }): JSX.Element {
  return (
    <span
      className="inline-block rounded-full ring-1 ring-white/30"
      style={{ width: size, height: size, backgroundColor: PLAYER_COLOR_HEX[color] }}
      aria-label={color}
    />
  );
}

const RESOURCE_META: Record<ResourceType, { label: string; from: string; to: string; icon: JSX.Element }> = {
  wood: {
    label: 'Wood',
    from: '#1d4a2c',
    to: '#0f2b1a',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-full w-full">
        <path d="M12 2 6 10h3l-4 6h4l-3 6h12l-3-6h4l-4-6h3L12 2z" />
      </svg>
    ),
  },
  brick: {
    label: 'Brick',
    from: '#8a4326',
    to: '#4d2312',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-full w-full">
        <path d="M3 6h8v4H3V6zm10 0h8v4h-8V6zM3 12h4v4H3v-4zm6 0h8v4H9v-4zm10 0h2v4h-2v-4zM3 18h8v2H3v-2zm10 0h8v2h-8v-2z" />
      </svg>
    ),
  },
  sheep: {
    label: 'Sheep',
    from: '#5f8f3e',
    to: '#33501f',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-full w-full">
        <path d="M7 9a4 4 0 0 1 3-3.9A4 4 0 0 1 17 6a3.5 3.5 0 0 1 2.4 4.7A3.5 3.5 0 0 1 17 16h-.3l-.7 4h-2l-.5-3h-3l-.5 3H8l-.7-4A3.8 3.8 0 0 1 7 9z" />
        <circle cx="17.5" cy="8.5" r="1" fill="#0f2b1a" />
      </svg>
    ),
  },
  wheat: {
    label: 'Wheat',
    from: '#b98f2e',
    to: '#6b4e14',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-full w-full">
        <path d="M12 2c1.5 1.5 1.5 3.5 0 5-1.5-1.5-1.5-3.5 0-5zm-4 4c1.8.4 3 1.9 3 3.7C9.2 9.3 8 7.8 8 6zm8 0c0 1.8-1.2 3.3-3 3.7 0-1.8 1.2-3.3 3-3.7zm-8 5c1.8.4 3 1.9 3 3.7-1.8-.4-3-1.9-3-3.7zm8 0c0 1.8-1.2 3.3-3 3.7 0-1.8 1.2-3.3 3-3.7zM11 15h2v7h-2v-7z" />
      </svg>
    ),
  },
  ore: {
    label: 'Ore',
    from: '#5b6472',
    to: '#2b313b',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-full w-full">
        <path d="M12 3l7 7-3 11H8L5 10l7-7zm0 4.2L8.4 10l1.8 8h3.6l1.8-8L12 7.2z" />
      </svg>
    ),
  },
};

/** Premium grouped resource card with count badge and hover tilt */
export function ResourceCard({
  type,
  count,
  selected = false,
  small = false,
  onClick,
}: {
  type: ResourceType;
  count?: number;
  selected?: boolean;
  small?: boolean;
  onClick?: () => void;
}): JSX.Element {
  const meta = RESOURCE_META[type];
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      whileHover={onClick ? { y: -10, scale: 1.06 } : undefined}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((e.clientY - r.top) / r.height - 0.5) * -14,
          y: ((e.clientX - r.left) / r.width - 0.5) * 14,
        });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      style={{ transform: `perspective(500px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
      className={`relative shrink-0 select-none rounded-xl border text-left shadow-panel transition-all duration-150 ${
        small ? 'h-20 w-14' : 'h-28 w-20'
      } ${selected ? 'border-gold-400 ring-2 ring-gold-400/60' : 'border-white/15'} ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <div
        className="absolute inset-0 rounded-xl"
        style={{ background: `linear-gradient(160deg, ${meta.from}, ${meta.to})` }}
      />
      <div className="absolute inset-0 rounded-xl bg-gradient-to-b from-white/15 via-transparent to-black/25" />
      <div className={`relative flex h-full flex-col items-center justify-between ${small ? 'p-1.5' : 'p-2'}`}>
        <span className={`font-display font-semibold tracking-wide text-white/90 ${small ? 'text-[9px]' : 'text-[11px]'}`}>
          {meta.label}
        </span>
        <span className={`text-white/90 ${small ? 'h-6 w-6' : 'h-9 w-9'}`}>{meta.icon}</span>
        <span className="h-3" />
      </div>
      {count !== undefined && (
        <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-gold-500 px-1 text-xs font-bold text-night-950 shadow-glow">
          {count}
        </span>
      )}
    </motion.button>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 19,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}): JSX.Element {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className="h-7 w-7 cursor-pointer rounded-lg border border-white/15 bg-white/5 text-sm font-bold text-slate-300 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-30"
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label="decrease"
      >
        −
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        className="h-7 w-7 cursor-pointer rounded-lg border border-white/15 bg-white/5 text-sm font-bold text-slate-300 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-30"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="increase"
      >
        +
      </button>
    </div>
  );
}

export function ToastStack(): JSX.Element {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  const styles: Record<string, string> = {
    info: 'border-white/15',
    success: 'border-emerald-400/40',
    error: 'border-red-400/40',
    gold: 'border-gold-400/50 shadow-glow',
  };
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-[70] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className={`glass pointer-events-auto cursor-pointer rounded-xl px-4 py-3 text-left ${styles[t.kind]}`}
          >
            <p className="text-sm font-semibold text-slate-100">{t.title}</p>
            {t.body && <p className="mt-0.5 text-xs text-slate-400">{t.body}</p>}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

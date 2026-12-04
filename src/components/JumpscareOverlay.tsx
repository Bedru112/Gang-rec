import { useEffect, useState } from 'react';
import { playJumpscareSound } from '../utils/sounds';

interface JumpscareOverlayProps {
  active: boolean;
  onFinish: () => void;
}

const JUMPSCARE_POSES = [
  'scale(1.25) translate(-14px, 10px) rotate(-3deg)',
  'scale(1.48) translate(16px, -12px) rotate(3deg)',
  'scale(1.38) translate(-10px, -14px) rotate(-2deg)',
  'scale(1.55) translate(10px, 14px) rotate(4deg)',
];

export function JumpscareOverlay({ active, onFinish }: JumpscareOverlayProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!active) return;

    playJumpscareSound();

    const flashTimer = window.setInterval(() => {
      setStep((p) => (p + 1) % 4);
    }, 55);

    const endTimer = window.setTimeout(() => {
      onFinish();
    }, 4000);

    return () => {
      clearInterval(flashTimer);
      clearTimeout(endTimer);
    };
  }, [active, onFinish]);

  if (!active) return null;

  const bgCls =
    step === 0
      ? 'bg-black'
      : step === 1
        ? 'bg-[#450009]'
        : step === 2
          ? 'bg-black'
          : 'bg-[#200004]';

  return (
    <div
      onClick={onFinish}
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden select-none cursor-pointer ${bgCls}`}
      role="alert"
      aria-label="Jumpscare"
    >
      <div
        className="relative w-full h-full flex items-center justify-center transition-transform duration-75 will-change-transform"
        style={{ transform: JUMPSCARE_POSES[step] }}
      >
        <svg
          viewBox="0 0 320 320"
          className="w-[132vmin] h-[132vmin] max-w-none drop-shadow-[0_0_70px_rgba(255,0,40,0.95)]"
        >
          {/* Massive distorted skull-like face */}
          <path
            d="M160 12 C76 12 32 70 32 148 C32 204 58 242 86 268 L104 312 L130 292 L160 316 L190 292 L216 312 L234 268 C262 242 288 204 288 148 C288 70 244 12 160 12 Z"
            fill={step % 2 === 0 ? '#ffffff' : '#fecdd3'}
          />
          {/* Deep hollow eye sockets */}
          <ellipse cx="104" cy="130" rx="38" ry="48" fill="#000000" />
          <ellipse cx="216" cy="130" rx="38" ry="48" fill="#000000" />
          {/* Piercing glowing pupils */}
          <circle cx="104" cy="135" r={step % 2 === 0 ? 9 : 13} fill="#ff002b" />
          <circle cx="216" cy="135" r={step % 2 === 0 ? 9 : 13} fill="#ff002b" />
          <circle cx="104" cy="135" r="3" fill="#ffffff" />
          <circle cx="216" cy="135" r="3" fill="#ffffff" />
          {/* Nose cavity */}
          <path d="M160 158 L140 200 L180 200 Z" fill="#000000" />
          {/* Giant screaming jaw */}
          <path
            d="M74 214 Q160 192 246 214 L232 292 Q160 314 88 292 Z"
            fill="#000000"
          />
          {/* Sharp teeth */}
          <polygon points="94,214 106,246 118,212" fill="#ffffff" />
          <polygon points="124,210 136,248 148,208" fill="#ffffff" />
          <polygon points="154,208 166,250 178,209" fill="#ffffff" />
          <polygon points="184,210 196,248 208,212" fill="#ffffff" />
          <polygon points="212,213 224,244 234,216" fill="#ffffff" />
          <polygon points="104,292 116,260 128,295" fill="#ffffff" />
          <polygon points="142,298 154,262 166,298" fill="#ffffff" />
          <polygon points="180,295 192,260 204,292" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}

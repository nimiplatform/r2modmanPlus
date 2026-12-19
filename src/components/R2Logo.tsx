import type { FC } from 'react';

interface R2LogoProps {
  readonly className?: string;
  readonly size?: number;
}

export const R2Logo: FC<R2LogoProps> = ({ className = '', size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="r2-svg-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0f3d46" />
        <stop offset="55%" stopColor="#0d6e6e" />
        <stop offset="100%" stopColor="#06282e" />
      </linearGradient>
      <linearGradient id="r2-svg-top" x1="16" y1="12" x2="48" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="100%" stopColor="#14b8a6" />
      </linearGradient>
      <linearGradient id="r2-svg-left" x1="14" y1="22" x2="32" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0f766e" />
        <stop offset="100%" stopColor="#064e3b" />
      </linearGradient>
      <linearGradient id="r2-svg-right" x1="32" y1="22" x2="50" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#047857" />
      </linearGradient>
      <linearGradient id="r2-svg-bolt" x1="28" y1="14" x2="38" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ecfdf5" />
        <stop offset="55%" stopColor="#a7f3d0" />
        <stop offset="100%" stopColor="#34d399" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#r2-svg-bg)" />
    <rect
      x="2.75"
      y="2.75"
      width="58.5"
      height="58.5"
      rx="13.25"
      stroke="#2dd4bf"
      strokeOpacity="0.38"
      strokeWidth="1.5"
    />
    <polygon points="32,11 50,21 32,31 14,21" fill="url(#r2-svg-top)" />
    <polygon points="14,21 32,31 32,52 14,42" fill="url(#r2-svg-left)" />
    <polygon points="50,21 32,31 32,52 50,42" fill="url(#r2-svg-right)" />
    <path
      d="M32 11L50 21V42L32 52L14 42V21L32 11Z"
      stroke="#a7f3d0"
      strokeOpacity="0.48"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M35.5 14L22.5 34.2H31.2L28.5 50L41.5 29.8H32.8L35.5 14Z"
      fill="url(#r2-svg-bolt)"
      stroke="#064e3b"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

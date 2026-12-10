import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="ltAppIconGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0A84FF" />
            <stop offset="100%" stopColor="#005EC4" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8.5" fill="url(#ltAppIconGrad)" />
        <path
          d="M8 21.5L13 12L18.5 17L24 9.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="21.5" r="2.3" fill="#34C759" />
        <circle cx="24" cy="9.5" r="2.5" fill="#FFFFFF" />
      </svg>
      {!compact && (
        <span className="font-display text-[19px] font-semibold tracking-tight text-[var(--ink)]">
          LogiTrack
        </span>
      )}
    </span>
  );
};

'use client';

import React from 'react';

interface BauhausBrandProps {
  compact?: boolean;
  subtitle?: string;
}

/**
 * Geometric Bauhaus emblem for MONETA:
 * primary blue circle, red square, yellow triangle, framed by ink rules.
 */
export function BauhausBrand({ compact = false, subtitle }: BauhausBrandProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className={`relative shrink-0 border-2 border-[#141414] bg-[#faf8f3] ${
          compact ? 'h-8 w-8' : 'h-10 w-10'
        }`}
        aria-hidden="true"
      >
        <span
          className="absolute bg-[#e3000f]"
          style={{ left: '10%', top: '12%', width: '44%', height: '44%' }}
        />
        <span
          className="absolute rounded-full bg-[#0057a8]"
          style={{ right: '8%', bottom: '10%', width: '48%', height: '48%' }}
        />
        <svg
          viewBox="0 0 24 24"
          className="absolute"
          style={{ left: '12%', bottom: '10%', width: '48%', height: '48%' }}
        >
          <polygon points="12,2 22,22 2,22" fill="#ffd300" stroke="#141414" strokeWidth="1.5" />
        </svg>
      </div>
      <div className="leading-none">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-display font-extrabold tracking-tight text-[#141414] ${
              compact ? 'text-base' : 'text-xl'
            }`}
          >
            MONETA
          </span>
          <span className="h-1.5 w-1.5 bg-[#e3000f]" aria-hidden="true" />
        </div>
        {subtitle && !compact && (
          <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#52504a]">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

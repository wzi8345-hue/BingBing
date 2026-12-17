import React from 'react'

/**
 * Architectural AI-Tech Ambient Backdrop ("有科技感、绝不杂乱"):
 * - Soft spectral horizon aurora washes (zero harsh neon)
 * - 32px micro-grid + 160px major sector lines + precision '+' calibration reticles,
 *   radially masked so center reading text stays 100% clean and effortless to scan
 * - Whisper-quiet geometric orbital drafting arcs in the upper-right horizon
 */
export function TeamHubTechBackdrop(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Layer 1: Soft Spectral Horizon Mesh */}
      <div className="th-tech-aurora absolute inset-0" />

      {/* Layer 2: Radially Masked Precision Blueprint Grid + Reticles */}
      <svg
        className="th-tech-grid-mask absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="th-minor-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke="var(--th-grid-minor)"
              strokeWidth="0.75"
            />
          </pattern>
          <pattern id="th-major-grid" width="160" height="160" patternUnits="userSpaceOnUse">
            <rect width="160" height="160" fill="url(#th-minor-grid)" />
            <path
              d="M 160 0 L 0 0 0 160"
              fill="none"
              stroke="var(--th-grid-major)"
              strokeWidth="1"
            />
            {/* Precision '+' reticle at major 160px sector intersection */}
            <path
              d="M -3.5 0 L 3.5 0 M 0 -3.5 L 0 3.5 M 156.5 0 L 163.5 0 M 160 -3.5 L 160 3.5 M 0 156.5 L 0 163.5 M -3.5 160 L 3.5 160"
              fill="none"
              stroke="var(--th-reticle)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#th-major-grid)" />
      </svg>

      {/* Layer 3: Restrained Aerospace Orbital Drafting Arcs (Upper-Right & Lower-Left) */}
      <svg
        className="absolute -top-24 -right-24 h-[560px] w-[560px] opacity-90"
        viewBox="0 0 560 560"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="420" cy="140" r="210" stroke="var(--th-arc-stroke)" strokeWidth="1" />
        <circle
          cx="420"
          cy="140"
          r="310"
          stroke="var(--th-arc-stroke)"
          strokeWidth="1"
          strokeDasharray="3 8"
        />
        <circle cx="420" cy="140" r="410" stroke="var(--th-grid-major)" strokeWidth="0.85" />
        <line
          x1="110"
          y1="140"
          x2="540"
          y2="140"
          stroke="var(--th-grid-major)"
          strokeWidth="0.75"
          strokeDasharray="2 6"
        />
        <line
          x1="420"
          y1="10"
          x2="420"
          y2="450"
          stroke="var(--th-grid-major)"
          strokeWidth="0.75"
          strokeDasharray="2 6"
        />
        <circle cx="210" cy="140" r="2.2" fill="var(--th-reticle)" />
        <circle cx="420" cy="350" r="2.2" fill="var(--th-reticle)" />
      </svg>
    </div>
  )
}

import React from 'react'
import type { TeamHubAgentId } from '../../../../shared/custom/team-hub/team-hub-types'

export function NexusBrandIcon({
  className = 'w-5 h-5'
}: {
  className?: string
}): React.JSX.Element {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
      <ellipse
        cx="16"
        cy="16"
        rx="11.5"
        ry="5.5"
        transform="rotate(45 16 16)"
        stroke="#38bdf8"
        strokeOpacity="0.78"
        strokeWidth="1.4"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="11.5"
        ry="5.5"
        transform="rotate(-45 16 16)"
        stroke="#818cf8"
        strokeOpacity="0.8"
        strokeWidth="1.4"
      />
      <polygon
        points="16,11.2 20.2,13.6 20.2,18.4 16,20.8 11.8,18.4 11.8,13.6"
        fill="#0f172a"
        stroke="#e2e8f0"
        strokeOpacity="0.72"
        strokeWidth="1"
      />
      <circle cx="16" cy="16" r="2.4" fill="#f59e0b" />
    </svg>
  )
}

export function TeamRailGlyph({ size = 16 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth="1.75" aria-hidden>
      <circle cx="12" cy="5" r="2.2" stroke="#f59e0b" />
      <circle cx="5.2" cy="17.5" r="2.1" stroke="#38bdf8" />
      <circle cx="12" cy="14" r="2.2" stroke="#818cf8" />
      <circle cx="18.8" cy="17.5" r="2.1" stroke="#34d399" />
      <path
        d="M12 7.2V11.8M10.2 15.1L7 16.6M13.8 15.1L17 16.6"
        stroke="currentColor"
        strokeOpacity="0.75"
      />
    </svg>
  )
}

export function AgentMedallion({ agent }: { agent: TeamHubAgentId }): React.JSX.Element {
  if (agent === 'kiro') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/12 shadow-[0_0_20px_-6px_rgba(245,158,11,0.7)]">
        <svg className="h-7 w-7" viewBox="0 0 32 32" fill="none" aria-hidden>
          <polygon
            points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
            stroke="#f59e0b"
            strokeOpacity="0.75"
            strokeWidth="1.3"
            fill="rgba(245,158,11,0.08)"
          />
          <circle
            cx="16"
            cy="16"
            r="6.8"
            stroke="#fbbf24"
            strokeDasharray="3 2"
            strokeWidth="1.2"
          />
          <circle cx="16" cy="16" r="3" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.2" />
        </svg>
      </div>
    )
  }
  if (agent === 'antigravity') {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/45 bg-sky-500/12">
        <svg className="h-6 w-6" viewBox="0 0 28 28" fill="none" aria-hidden>
          <circle cx="14" cy="14" r="11" stroke="#38bdf8" strokeOpacity="0.75" strokeWidth="1.3" />
          <circle cx="14" cy="14" r="6.5" stroke="#7dd3fc" strokeOpacity="0.7" strokeWidth="1.2" />
          <path
            d="M14 9.2L15.3 12.6H18.9L16 14.7L17.1 18.1L14 16L10.9 18.1L12 14.7L9.1 12.6H12.7L14 9.2Z"
            fill="#38bdf8"
            fillOpacity="0.88"
          />
        </svg>
      </div>
    )
  }
  if (agent === 'codex') {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-400/50 bg-indigo-500/15">
        <svg className="h-6 w-6" viewBox="0 0 28 28" fill="none" aria-hidden>
          <polygon
            points="14,2.5 24,8.5 24,19.5 14,25.5 4,19.5 4,8.5"
            stroke="#818cf8"
            strokeOpacity="0.8"
            strokeWidth="1.3"
            fill="rgba(129,140,248,0.12)"
          />
          <path
            d="M15.2 6.8L9.6 15H14L12.8 21.2L18.4 13H14L15.2 6.8Z"
            fill="#c7d2fe"
            stroke="#818cf8"
            strokeWidth="0.9"
          />
        </svg>
      </div>
    )
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-emerald-500/12">
      <svg className="h-6 w-6" viewBox="0 0 28 28" fill="none" aria-hidden>
        <path
          d="M14 3L23.5 6.8V14.2C23.5 19.6 19.4 23.8 14 25.4C8.6 23.8 4.5 19.6 4.5 14.2V6.8L14 3Z"
          stroke="#34d399"
          strokeOpacity="0.82"
          strokeWidth="1.3"
          fill="rgba(52,211,153,0.1)"
        />
        <path
          d="M10.2 14.2L12.9 16.9L18.1 11.4"
          stroke="#a7f3d0"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

export function QuotaRing({
  percent,
  color,
  exhausted = false
}: {
  percent: number
  color: string
  exhausted?: boolean
}): React.JSX.Element {
  const clamped = Math.max(0, Math.min(100, percent))
  const circumference = 88
  const dashOffset = circumference - (clamped / 100) * circumference
  return (
    <svg className="h-9 w-9 shrink-0 -rotate-90" viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r="14"
        fill="none"
        stroke={exhausted ? '#fb7185' : color}
        strokeWidth="3"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        strokeLinecap="round"
      />
    </svg>
  )
}

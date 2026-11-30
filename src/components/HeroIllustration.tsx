import { useId, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import heroImage from '../assets/artha-hero.png'
import './HeroIllustration.css'

const orbit = { cx: 810, cy: 644, rx: 644, ry: 135 }

function OrbitArc({ side }: { side: 'rear' | 'front' }) {
  const clipId = useId()
  const isFront = side === 'front'

  return (
    <svg
      className={`hero-orbit hero-orbit--${side}`}
      viewBox="0 0 1536 1024"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x="0"
            y={isFront ? orbit.cy : 0}
            width="1536"
            height={isFront ? 1024 - orbit.cy : orbit.cy}
          />
        </clipPath>
      </defs>
      <g transform={`rotate(-18 ${orbit.cx} ${orbit.cy})`}>
        <g clipPath={`url(#${clipId})`}>
          <ellipse {...orbit} className="hero-orbit__track" />
          <ellipse {...orbit} pathLength="100" className="hero-orbit__highlight hero-orbit__halo" />
          <ellipse {...orbit} pathLength="100" className="hero-orbit__highlight hero-orbit__core" />
        </g>
      </g>
    </svg>
  )
}

export function HeroIllustration({ className }: { className?: string }) {
  const [paused, setPaused] = useState(false)
  const Icon = paused ? Play : Pause
  const action = paused ? 'Resume orbit animation' : 'Pause orbit animation'

  return (
    <div className={`hero-illustration ${className ?? ''}`} data-orbit-paused={paused}>
      <OrbitArc side="rear" />
      <img
        className="hero-illustration__image"
        src={heroImage}
        alt=""
        width={1536}
        height={1024}
        fetchPriority="high"
      />
      <OrbitArc side="front" />
      <button
        className="hero-illustration__orbit-control"
        type="button"
        aria-label={action}
        title={action}
        onClick={() => setPaused((previous) => !previous)}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

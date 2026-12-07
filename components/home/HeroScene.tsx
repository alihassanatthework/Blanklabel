/**
 * Hero artwork: a label prints, is stuck on a box and ships. Pure SVG with CSS loops (globals.css),
 * so it needs no JavaScript; under reduced motion it rests as a labelled box.
 */
export function HeroScene() {
  const BLUE = "var(--color-logo-blue)";
  const GREEN = "var(--color-logo-green)";
  return (
    <div aria-hidden>
      <svg viewBox="0 0 320 240" className="block h-auto w-full overflow-visible">
        <defs>
          {/* Hides the label until it comes out of the printer slot. */}
          <clipPath id="hero-slot">
            <rect x="-100" y="86" width="600" height="200" />
          </clipPath>
        </defs>

        <ellipse cx="236" cy="222" rx="76" ry="7" fill="#c5d5ee" />
        <g className="hero-box">
          <polygon points="170,130 190,112 316,112 296,130" fill="#d9b98c" />
          <rect x="170" y="130" width="126" height="90" fill="#c9a675" />
          <polygon points="296,130 316,112 316,202 296,220" fill="#bd9764" />
          <polygon points="224,130 244,112 262,112 242,130" fill="#4670b8" />
          <rect x="224" y="130" width="18" height="10" fill="#2f5da8" />
          {/* Brand tag on the box */}
          <rect x="176" y="156" width="58" height="38" rx="4" fill="#fff" />
          <image href="/logo.png" x="179" y="159" width="52" height="32" preserveAspectRatio="xMidYMid meet" />
        </g>

        <rect x="14" y="26" width="140" height="64" rx="12" fill={BLUE} />
        <rect x="28" y="38" width="46" height="8" rx="4" fill="#2f5da8" />
        <rect x="28" y="52" width="28" height="4" rx="2" fill="#2f5da8" />
        <circle cx="136" cy="42" r="5" fill={GREEN} />
        <rect x="40" y="82" width="88" height="6" rx="3" fill="#85a6d9" />

        <g clipPath="url(#hero-slot)">
          <g transform="translate(48 88)">
            <g className="hero-label">
              <path d="M0 0H72V80L58 94H0Z" fill="#fff" stroke="#2f5da8" />
              <path d="M72 80H58V94Z" fill="#c5d5ee" stroke="#2f5da8" />
              <rect x="7" y="9" width="34" height="6" fill={BLUE} />
              <rect x="48" y="7" width="16" height="10" fill={GREEN} />
              <path d="M7 28H58M7 36H50M7 44H54" stroke="#85a6d9" strokeWidth="3" />
              <path
                d="M10 56v24M15 56v24M18 56v24M25 56v24M29 56v24M36 56v24M39 56v24M46 56v24M50 56v24"
                stroke={BLUE}
                strokeWidth="2.5"
              />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}

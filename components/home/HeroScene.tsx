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
          <linearGradient id="hero-printer-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#85a6d9" />
            <stop offset="1" stopColor="#2f5da8" />
          </linearGradient>
          <linearGradient id="hero-printer-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a5599" />
            <stop offset="0.55" style={{ stopColor: BLUE }} />
            <stop offset="1" stopColor="#14305f" />
          </linearGradient>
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

        {/* 3D printer: side and back first, then the lid and the front face. Depth matches the box. */}
        <path
          d="M14 50Q14 42 20 37L33 26Q38 22 45 22H166Q176 22 176 32V62Q176 69 170 74L156 86Q151 90 144 90H24Q14 90 14 80Z"
          fill="#102a57"
        />
        <path d="M16 45Q17 41 21 37L33 26Q38 22 45 22H166Q174 22 175 27L158 42Q154 40 146 40H24Q19 40 16 45Z" fill="url(#hero-printer-top)" />
        <path d="M46 36L59 25.5H142L129 36Z" fill="#2f5da8" stroke="#85a6d9" strokeWidth="0.8" strokeLinejoin="round" />
        <rect x="14" y="40" width="140" height="50" rx="10" fill="url(#hero-printer-front)" />
        <path d="M23 41H145" stroke="#85a6d9" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M161 45L170 37M161 52L170 44M161 59L170 51" stroke="#2f5da8" strokeWidth="2" strokeLinecap="round" />
        <rect x="28" y="50" width="46" height="8" rx="4" fill="#2f5da8" />
        <rect x="28" y="64" width="28" height="4" rx="2" fill="#2f5da8" />
        <circle cx="136" cy="54" r="8" fill={GREEN} opacity="0.25" />
        <circle cx="136" cy="54" r="5" fill={GREEN} />
        <circle cx="134.5" cy="52.5" r="1.5" fill="#fff" opacity="0.7" />
        {/* Output slot and tray lip */}
        <rect x="36" y="77" width="96" height="10" rx="5" fill="#0b1f3a" />
        <path d="M40 84H128L133 90H35Z" fill="#85a6d9" />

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

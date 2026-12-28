// The back of a rig parked at night: rear doors with their windows lit from
// inside, warning lamps, and the red and yellow-green chevrons US ambulances
// carry on the rear (NFPA 1917). Drawn here rather than shipped as an image so
// it stays sharp at every size and costs nothing to load.
export default function RigRear() {
  return (
    <div className="px-rig" aria-hidden="true">
      <svg viewBox="0 0 420 540" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="rr-cab" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFE3A6" />
            <stop offset="1" stopColor="#D99A4A" />
          </linearGradient>
          <radialGradient id="rr-glow" cx=".5" cy=".35" r=".6">
            <stop offset="0" stopColor="#F2B35A" stopOpacity=".28" />
            <stop offset="1" stopColor="#F2B35A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="rr-lamp" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#FF4A3D" stopOpacity=".9" />
            <stop offset="1" stopColor="#FF4A3D" stopOpacity="0" />
          </radialGradient>
          <pattern id="rr-chevL" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="22" height="44" fill="#D2232A" />
            <rect x="22" width="22" height="44" fill="#D4EE3C" />
          </pattern>
          <pattern id="rr-chevR" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width="22" height="44" fill="#D2232A" />
            <rect x="22" width="22" height="44" fill="#D4EE3C" />
          </pattern>
        </defs>
        <ellipse cx="210" cy="300" rx="260" ry="260" fill="url(#rr-glow)" />
        <ellipse cx="210" cy="528" rx="200" ry="12" fill="#000" opacity=".55" />
        <rect x="30" y="34" width="360" height="462" rx="10" fill="#E6E3DA" />
        <rect x="30" y="34" width="360" height="26" rx="10" fill="#CFCBC0" />
        <circle cx="58" cy="47" r="30" fill="url(#rr-lamp)" />
        <circle cx="362" cy="47" r="30" fill="url(#rr-lamp)" />
        <rect x="44" y="40" width="30" height="14" rx="3" fill="#E8352B" />
        <rect x="346" y="40" width="30" height="14" rx="3" fill="#E8352B" />
        <rect x="186" y="42" width="48" height="10" rx="3" fill="#F2F0EA" />
        <rect x="52" y="78" width="148" height="390" rx="5" fill="#ECEAE3" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="220" y="78" width="148" height="390" rx="5" fill="#ECEAE3" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="70" y="96" width="112" height="124" rx="4" fill="url(#rr-cab)" />
        <rect x="238" y="96" width="112" height="124" rx="4" fill="url(#rr-cab)" />
        <path d="M70 200 L120 150 L182 182 L182 220 L70 220Z" fill="#B97A3A" opacity=".45" />
        <path d="M238 220 L238 170 L300 138 L350 160 L350 220Z" fill="#B97A3A" opacity=".35" />
        <rect x="52" y="292" width="148" height="176" fill="url(#rr-chevL)" />
        <rect x="220" y="292" width="148" height="176" fill="url(#rr-chevR)" />
        <rect x="52" y="292" width="148" height="176" rx="5" fill="none" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="220" y="292" width="148" height="176" rx="5" fill="none" stroke="#BDB9AE" strokeWidth="2" />
        <rect x="180" y="242" width="10" height="34" rx="3" fill="#8D897F" />
        <rect x="230" y="242" width="10" height="34" rx="3" fill="#8D897F" />
        <rect x="18" y="478" width="384" height="34" rx="4" fill="#2A2D2A" />
        <g stroke="#3D413C" strokeWidth="3">
          <line x1="40" y1="487" x2="380" y2="487" />
          <line x1="40" y1="495" x2="380" y2="495" />
          <line x1="40" y1="503" x2="380" y2="503" />
        </g>
        <rect x="40" y="440" width="22" height="14" rx="2" fill="#B3261E" />
        <rect x="358" y="440" width="22" height="14" rx="2" fill="#B3261E" />
      </svg>
    </div>
  );
}

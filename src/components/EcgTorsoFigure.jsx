export default function EcgTorsoFigure({ figureRef, place, startDrag, style, scrub = [], misplaced = [] }) {
  return (
    <svg ref={figureRef} viewBox="0 0 200 500" role="img" aria-label="Front view of the body for ECG electrode placement"
      style={{ display: "block", ...style }}>
      <defs>
        <linearGradient id="anatomySkin" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#899196" />
          <stop offset=".22" stopColor="#D8DDDE" />
          <stop offset=".52" stopColor="#F0F2F1" />
          <stop offset=".8" stopColor="#D4D9DA" />
          <stop offset="1" stopColor="#8B9499" />
        </linearGradient>
        <linearGradient id="anatomyLimb" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#929A9E" />
          <stop offset=".48" stopColor="#E7EAEA" />
          <stop offset="1" stopColor="#9AA2A5" />
        </linearGradient>
        <radialGradient id="anatomyShade">
          <stop offset="0" stopColor="#FFF" stopOpacity=".42" />
          <stop offset="1" stopColor="#59636A" stopOpacity=".18" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="480" rx="66" ry="12" fill="#000" opacity=".22" />
      <path d="M91 320 C84 323 76 320 69 315 C72 332 73 348 71 367 L67 423 L65 476 C64 486 69 491 78 491 L88 489 C92 487 91 481 90 473 L96 405 L98 349 C98 336 96 326 91 320 Z M109 320 C116 323 124 320 131 315 C128 332 127 348 129 367 L133 423 L135 476 C136 486 131 491 122 491 L112 489 C108 487 109 481 110 473 L104 405 L102 349 C102 336 104 326 109 320 Z"
        fill="url(#anatomyLimb)" stroke="#747D81" strokeOpacity=".7" strokeWidth="1.5" />
      <path d="M76 475 C72 485 67 491 62 496 C59 499 64 501 74 500 L91 498 C96 497 98 493 95 489 M124 475 C128 485 133 491 138 496 C141 499 136 501 126 500 L109 498 C104 497 102 493 105 489"
        fill="url(#anatomyLimb)" stroke="#747D81" strokeOpacity=".7" strokeWidth="1.3" />
      <path d="M51 122 C44 124 39 132 37 144 L31 187 C29 202 33 214 36 228 L41 273 C42 287 46 297 52 296 C58 295 57 284 56 273 L53 230 L58 196 L63 154 C65 140 62 128 51 122 Z M149 122 C156 124 161 132 163 144 L169 187 C171 202 167 214 164 228 L159 273 C158 287 154 297 148 296 C142 295 143 284 144 273 L147 230 L142 196 L137 154 C135 140 138 128 149 122 Z"
        fill="url(#anatomyLimb)" stroke="#697378" strokeOpacity=".65" strokeWidth="1.5" />
      <path d="M52 286 C47 292 45 300 46 307 C47 314 52 317 57 313 L62 305 C64 302 62 297 59 293 L56 286 M148 286 C153 292 155 300 154 307 C153 314 148 317 143 313 L138 305 C136 302 138 297 141 293 L144 286"
        fill="url(#anatomyLimb)" stroke="#697378" strokeOpacity=".65" strokeWidth="1.3" />
      <path d="M82 104 C75 112 68 115 59 118 C51 121 48 128 51 138 L66 181 C70 201 70 225 68 247 C66 271 68 296 70 313 C72 327 81 334 91 336 L109 336 C119 334 128 327 130 313 C132 296 134 271 132 247 C130 225 130 201 134 181 L149 138 C152 128 149 121 141 118 C132 115 125 112 118 104 C114 115 108 120 100 121 C92 120 86 115 82 104 Z"
        fill="url(#anatomySkin)" stroke="#747D81" strokeOpacity=".75" strokeWidth="1.6" />
      <path d="M86 89 C88 101 87 108 81 115 L100 133 L119 115 C113 108 112 101 114 89"
        fill="url(#anatomySkin)" stroke="#747D81" strokeOpacity=".65" strokeWidth="1.4" />
      <ellipse cx="100" cy="58" rx="25" ry="35" fill="url(#anatomySkin)" stroke="#747D81" strokeOpacity=".7" strokeWidth="1.5" />
      <ellipse cx="74" cy="61" rx="4" ry="8" fill="#CBD0D1" stroke="#747D81" strokeOpacity=".5" />
      <ellipse cx="126" cy="61" rx="4" ry="8" fill="#CBD0D1" stroke="#747D81" strokeOpacity=".5" />
      <path d="M100 54 C100 54 96 57 97 61 M92 67 Q100 70 108 67" fill="none" stroke="#697378" strokeOpacity=".45" strokeWidth="1.5" />
      <ellipse cx="100" cy="62" rx="25" ry="35" fill="url(#anatomyShade)" opacity=".42" />
      <g fill="none" stroke="#778186" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
        <path d="M73 130 C82 126 89 128 100 135 C111 128 118 126 127 130" strokeOpacity=".38" strokeWidth="1.7" />
        <path d="M94 124 L100 131 L106 124" strokeOpacity=".42" strokeWidth="1.4" />
        <path d="M100 135 L100 237" strokeOpacity=".3" strokeWidth="1.5" />
        <path d="M73 178 C83 182 91 183 100 183 C109 183 117 182 127 178" strokeOpacity=".27" strokeWidth="1.2" />
        <circle cx="78" cy="181" r="2" fill="#778186" fillOpacity=".24" stroke="none" />
        <circle cx="122" cy="181" r="2" fill="#778186" fillOpacity=".24" stroke="none" />
        <path d="M76 239 C83 245 91 248 100 249 C109 248 117 245 124 239" strokeOpacity=".3" strokeWidth="1.5" />
      </g>
      {/* Where the prep pad has been rubbed: a faint wet sheen, nothing more. */}
      <g style={{ pointerEvents: "none" }}>
        {scrub.map((point, i) => <circle key={i} cx={point.x} cy={point.y} r="5" fill="#CFE8F0" opacity=".08" />)}
      </g>
      {Object.entries(place).filter(([, point]) => point).map(([key, point]) => (
        <g key={key} onPointerDown={(event) => startDrag(key, event)} style={{ cursor: "grab", touchAction: "none" }}>
          {misplaced.includes(key) && <circle cx={point.x} cy={point.y} r="18" fill="none" stroke="#E5484D" strokeWidth="2" data-misplaced />}
          <circle cx={point.x} cy={point.y} r="14" fill="#111A20" opacity=".25" />
          <circle cx={point.x} cy={point.y} r="12" fill={key === "RA" ? "#E9EDE6" : key === "LA" ? "#3A3F45" : key === "RL" ? "#3FA65A" : "#C23B3B"}
            stroke="#F2F4F4" strokeWidth="2" />
          <text x={point.x} y={point.y + 3.2} textAnchor="middle" fill={key === "LA" ? "#FFF" : "#172027"} fontSize="7" fontWeight="700"
            style={{ pointerEvents: "none", userSelect: "none" }}>{key}</text>
        </g>
      ))}
    </svg>
  );
}

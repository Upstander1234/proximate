import { C } from "../theme.js";

export const VIEW_BOX = "0 0 180 360";
// eslint-disable-next-line react-refresh/only-export-components
export const viewBox = VIEW_BOX;

// eslint-disable-next-line react-refresh/only-export-components
export const REGION_ANCHORS = {
  head: { x: 90, y: 38 },
  neck: { x: 90, y: 69 },
  torso: { x: 90, y: 115 },
  abdo: { x: 90, y: 183 },
  armR: { x: 39, y: 139 },
  armL: { x: 141, y: 139 },
  legR: { x: 69, y: 281 },
  legL: { x: 111, y: 281 },
};

const REGIONS = [
  {
    id: "head",
    label: "Head",
    d: "M90 10 C76 10 68 21 68 37 C68 52 76 63 90 66 C104 63 112 52 112 37 C112 21 104 10 90 10Z",
  },
  {
    id: "neck",
    label: "Neck",
    d: "M77 57 C80 63 80 69 76 75 L70 83 C77 89 103 89 110 83 L104 75 C100 69 100 63 103 57 C96 63 84 63 77 57Z",
  },
  {
    id: "torso",
    label: "Chest",
    d: "M77 66 C72 68 65 70 57 72 C51 74 48 81 51 91 L59 114 C61 128 60 145 62 159 C63 169 69 175 78 177 L102 177 C111 175 117 169 118 159 C120 145 119 128 121 114 L129 91 C132 81 129 74 123 72 C115 70 108 68 103 66 C100 72 97 76 90 77 C83 76 80 72 77 66Z",
  },
  {
    id: "abdo",
    label: "Abdomen",
    d: "M62 153 C70 158 80 160 90 160 C100 160 110 158 118 153 L119 187 C119 199 111 210 101 215 C97 217 94 214 90 210 C86 214 83 217 79 215 C69 210 61 199 61 187Z",
  },
  {
    id: "armR",
    label: "Right arm",
    d: "M57 72 C50 75 47 82 45 93 L38 119 C35 130 33 143 30 157 L25 180 C24 187 26 193 28 198 L31 207 C32 211 35 212 37 209 L37 201 L40 207 C42 211 45 209 44 205 L42 195 C41 190 43 184 45 177 L54 154 C60 139 65 124 67 109 L72 88 C73 81 67 75 57 72Z",
  },
  {
    id: "armL",
    label: "Left arm",
    d: "M123 72 C130 75 133 82 135 93 L142 119 C145 130 147 143 150 157 L155 180 C156 187 154 193 152 198 L149 207 C148 211 145 212 143 209 L143 201 L140 207 C138 211 135 209 136 205 L138 195 C139 190 137 184 135 177 L126 154 C120 139 115 124 113 109 L108 88 C107 81 113 75 123 72Z",
  },
  {
    id: "legR",
    label: "Right leg",
    d: "M67 203 C72 207 80 211 90 212 C88 226 86 244 85 260 C84 270 82 279 81 290 L78 331 C78 338 75 343 71 348 C67 353 61 354 56 352 C52 350 53 347 58 344 L67 336 L65 317 L64 286 C63 273 62 263 62 251 L60 222 C60 213 62 207 67 203Z",
  },
  {
    id: "legL",
    label: "Left leg",
    d: "M113 203 C108 207 100 211 90 212 C92 226 94 244 95 260 C96 270 98 279 99 290 L102 331 C102 338 105 343 109 348 C113 353 119 354 124 352 C128 350 127 347 122 344 L113 336 L115 317 L116 286 C117 273 118 263 118 251 L120 222 C120 213 118 207 113 203Z",
  },
];

const TINTS = {
  injured: C.violet,
  severe: C.red,
  treated: C.hr,
};

function AnatomyRegion({ region, active, tint, treated, onPick }) {
  const selected = active === region.id;
  const stroke = selected ? C.amber : treated ? C.hr : "#7D898F";
  const strokeWidth = selected ? 2.4 : treated ? 1.8 : 1;

  // Hit area for armR and armL only (transparent overlay for click detection)
  const isArm = region.id === "armR" || region.id === "armL";

  return (
    <g>
      {isArm && (
        <path
          d={region.d}
          fill="transparent"
          stroke="transparent"
          strokeWidth={20}
          pointerEvents="all"
          aria-hidden="true"
          onClick={() => onPick?.(region.id)}
          style={{cursor:"pointer"}}
        />
      )}
      <path
        d={region.d}
        fill="#AEB8BC"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        className="anatomy-region"
        role="button"
        tabIndex={0}
        aria-label={region.label}
        aria-pressed={selected}
        onClick={() => onPick?.(region.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onPick?.(region.id);
          }
        }}
        style={{ cursor: "pointer" }}
      />
      {tint && (
        <path
          d={region.d}
          fill={TINTS[tint]}
          fillOpacity={tint === "treated" ? 0.18 : 0.48}
          pointerEvents="none"
        />
      )}
    </g>
  );
}

export default function AnatomyFigure({
  view = "front",
  active,
  onPick,
  tints = {},
  marks = [],
  ivSites = [],
  treatedRegions = [],
  height = 300,
}) {
  const back = view === "back";

  return (
    <svg
      viewBox={VIEW_BOX}
      role="group"
      aria-label={`${back ? "Back" : "Front"} view of the body`}
      style={{ display: "block", width: "100%", height, maxHeight: height }}
      preserveAspectRatio="xMidYMid meet"
    >
      <style>{`
        .anatomy-region { transition: filter 120ms ease, stroke-width 120ms ease; }
        .anatomy-region:hover, .anatomy-region:focus-visible { filter: brightness(1.13); }
        .anatomy-region:focus-visible { outline: none; stroke: ${C.amber}; stroke-width: 2.4; }
      `}</style>

      <text x="15" y="185" textAnchor="middle" fill={C.dim} opacity="0.62" fontSize="10" fontFamily="sans-serif">R</text>
      <text x="165" y="185" textAnchor="middle" fill={C.dim} opacity="0.62" fontSize="10" fontFamily="sans-serif">L</text>

      {REGIONS.map((region) => (
        <AnatomyRegion
          key={region.id}
          region={region}
          active={active}
          tint={tints[region.id]}
          treated={treatedRegions.includes(region.id)}
          onPick={onPick}
        />
      ))}

      {back ? (
        <g fill="none" stroke="#718087" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" pointerEvents="none">
          <path d="M90 79 C86 100 87 125 90 149 C91 160 90 169 90 176" strokeWidth="1.5" />
          <path d="M72 91 C76 85 82 83 88 85 M108 91 C104 85 98 83 92 85" strokeWidth="1.2" />
          <path d="M74 163 C79 169 84 171 90 171 C96 171 101 169 106 163" strokeWidth="1.2" />
          <path d="M78 219 C81 230 84 234 90 235 C96 234 99 230 102 219" strokeWidth="1.1" />
          <path d="M67 268 C73 273 78 273 84 269 M96 269 C102 273 107 273 113 268" strokeWidth="1" />
        </g>
      ) : (
        <g fill="none" stroke="#718087" strokeLinecap="round" strokeLinejoin="round" opacity="0.43" pointerEvents="none">
          <path d="M74 91 C79 86 84 84 90 85 C96 84 101 86 106 91" strokeWidth="1.2" />
          <path d="M79 104 C84 107 87 108 90 108 C93 108 96 107 101 104" strokeWidth="1.1" />
          <path d="M90 105 L88 119 L92 119" strokeWidth="1" />
          <path d="M85 126 C88 128 92 128 95 126" strokeWidth="1" />
          <path d="M77 163 C82 166 86 167 90 167 C94 167 98 166 103 163" strokeWidth="1.2" />
          <path d="M90 170 L90 204 M77 181 C81 183 85 184 90 184 C95 184 99 183 103 181 M78 193 C82 195 86 196 90 196 C94 196 98 195 102 193" strokeWidth="0.9" />
          <path d="M72 252 C77 256 81 256 85 252 M95 252 C99 256 103 256 108 252" strokeWidth="1" />
        </g>
      )}

      <g pointerEvents="none">
        {ivSites.filter((region) => REGION_ANCHORS[region]).map((region) => {
          const { x, y } = REGION_ANCHORS[region];
          return (
            <g key={`iv-${region}`} transform={`translate(${x + 7} ${y - 5})`}>
              <path d="M-4 3 L4 -3" stroke={C.hr} strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="4" cy="-3" r="2" fill={C.hr} />
            </g>
          );
        })}
        {marks.filter((mark) => Number.isFinite(mark.x) && Number.isFinite(mark.y)).map((mark, index) => (
          <g key={`mark-${mark.region || "site"}-${index}`}>
            <circle cx={mark.x} cy={mark.y} r="3" fill={mark.color || C.amber} stroke="#0B0F12" strokeWidth="1" />
            {mark.label && (
              <text x={mark.x + 5} y={mark.y - 4} fill={mark.color || C.text} fontSize="7" fontFamily="sans-serif">
                {mark.label}
              </text>
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}

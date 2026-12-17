const leafSets = [
  [-42, -20, 0, 20, 42],
  [-62, -32, 0, 32, 62, -12, 14],
  [-22, 0, 22],
  [-52, -16, 16, 52, 0],
];

export function Plant({ variant = 0, color = '#4F7A5E', pot = '#CF8662' }) {
  const angles = leafSets[variant % leafSets.length];

  return (
    <svg viewBox="-130 -210 260 280" className="art" aria-hidden="true">
      {angles.map((a, i) => (
        <g key={i} className="leaf">
          <g transform={`rotate(${a}) scale(${0.78 + (i % 3) * 0.14})`}>
            <path
              d="M0 0 C 36 -42 36 -124 0 -176 C -36 -124 -36 -42 0 0Z"
              fill={color}
              opacity={0.95 - i * 0.07}
            />
            <path d="M0 -4 L0 -160" stroke="rgba(255,255,255,.28)" strokeWidth="1" />
          </g>
        </g>
      ))}
      <path d="M-38 -2 L38 -2 L30 58 L-30 58Z" fill={pot} />
      <rect x="-42" y="-8" width="84" height="8" fill={pot} />
      <rect x="-42" y="-8" width="84" height="8" fill="rgba(255,255,255,.18)" />
    </svg>
  );
}

const planterShapes = [
  <path key="0" d="M-50 -60 L50 -60 L42 60 L-42 60Z" />,
  <path key="1" d="M-74 -34 Q-74 62 0 62 Q74 62 74 -34Z" />,
  <rect key="2" x="-48" y="-72" width="96" height="132" />,
  <path key="3" d="M-40 -72 L40 -72 L58 60 L-58 60Z" />,
];

export function Planter({ variant = 0, color = '#D9CFB8' }) {
  const rimY = variant % 4 === 1 ? -34 : variant % 4 === 2 ? -72 : variant % 4 === 3 ? -72 : -60;

  return (
    <svg viewBox="-100 -100 200 180" className="art" aria-hidden="true">
      <ellipse cx="0" cy="68" rx="62" ry="5" fill="rgba(0,0,0,.12)" />
      <g fill={color}>{planterShapes[variant % 4]}</g>
      <rect x="-80" y={rimY - 2} width="160" height="3" fill="rgba(255,255,255,.22)" />
      <path d="M-36 -60 L-30 60" stroke="rgba(255,255,255,.14)" strokeWidth="6" />
    </svg>
  );
}

export function Bottle({ color = '#2E4638' }) {
  return (
    <svg viewBox="-60 -110 120 200" className="art" aria-hidden="true">
      <ellipse cx="0" cy="84" rx="38" ry="4" fill="rgba(0,0,0,.12)" />
      <rect x="-12" y="-102" width="24" height="16" fill="#22302A" />
      <rect x="-8" y="-86" width="16" height="12" fill={color} />
      <path d="M-38 -66 Q-38 -74 -30 -74 L30 -74 Q38 -74 38 -66 L38 80 L-38 80Z" fill={color} />
      <rect x="-30" y="-34" width="60" height="78" fill="rgba(255,255,255,.92)" />
      <rect x="-22" y="-20" width="44" height="4" fill={color} />
      <rect x="-22" y="-8" width="30" height="2" fill="rgba(34,48,42,.4)" />
      <rect x="-22" y="0" width="36" height="2" fill="rgba(34,48,42,.4)" />
      <rect x="-22" y="8" width="24" height="2" fill="rgba(34,48,42,.4)" />
    </svg>
  );
}
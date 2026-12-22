interface SvgDiagramProps {
  id: 'circuit' | 'cell' | 'atmosphere' | 'tectonics';
  className?: string;
}

export function SvgDiagram({ id, className = 'w-full h-full' }: SvgDiagramProps) {
  if (id === 'circuit') {
    return (
      <svg
        viewBox="0 0 640 420"
        className={className}
        role="img"
        aria-label="Parallel resistor circuit diagram with 12V battery, ammeter, and two branches R1 and R2"
      >
        <rect width="640" height="420" fill="#fbf7ef" />
        {/* Subtle drafting grid */}
        <g stroke="#e6ddcb" strokeWidth="1">
          {Array.from({ length: 15 }).map((_, i) => (
            <line key={`vx-${i}`} x1={i * 44} y1="0" x2={i * 44} y2="420" />
          ))}
          {Array.from({ length: 10 }).map((_, i) => (
            <line key={`hy-${i}`} x1="0" y1={i * 44} x2="640" y2={i * 44} />
          ))}
        </g>

        <text x="320" y="38" textAnchor="middle" fill="#1e1b17" fontSize="18" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
          Parallel DC Network — Source Voltage: 12 V
        </text>

        {/* Main rails */}
        <g fill="none" stroke="#24303e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Left battery loop */}
          <polyline points="110,190 110,95 510,95 510,335 110,335 110,235" />
          {/* Inner branch R1 */}
          <line x1="305" y1="95" x2="305" y2="165" />
          <line x1="305" y1="265" x2="305" y2="335" />
          {/* Outer branch R2 */}
          <line x1="510" y1="165" x2="510" y2="265" opacity="0" />
        </g>

        {/* Battery symbol */}
        <line x1="84" y1="190" x2="136" y2="190" stroke="#1e1b17" strokeWidth="4" />
        <line x1="96" y1="206" x2="124" y2="206" stroke="#1e1b17" strokeWidth="6" />
        <line x1="84" y1="221" x2="136" y2="221" stroke="#1e1b17" strokeWidth="4" />
        <line x1="96" y1="235" x2="124" y2="235" stroke="#1e1b17" strokeWidth="6" />
        <text x="64" y="218" textAnchor="end" fill="#c8413d" fontSize="18" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          12V
        </text>
        <text x="128" y="182" fill="#c8413d" fontSize="16" fontWeight="700">+</text>
        <text x="128" y="255" fill="#3575b8" fontSize="18" fontWeight="700">−</text>

        {/* Ammeter A on top rail */}
        <circle cx="205" cy="95" r="24" fill="#fffdf8" stroke="#3575b8" strokeWidth="3.2" />
        <text x="205" y="102" textAnchor="middle" fill="#3575b8" fontSize="20" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          A
        </text>
        <text x="205" y="140" textAnchor="middle" fill="#3575b8" fontSize="13" fontWeight="600">
          Total Current (I)
        </text>

        {/* Branch 1 Resistor R1 = 6 Ohm */}
        <polyline
          points="305,165 290,175 320,192 290,209 320,226 290,243 320,256 305,265"
          fill="none"
          stroke="#d99b26"
          strokeWidth="3.6"
          strokeLinejoin="round"
        />
        <text x="336" y="210" fill="#1e1b17" fontSize="16" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          R1 = 6 Ω
        </text>
        <text x="336" y="232" fill="#5b5346" fontSize="13">Branch 1</text>

        {/* Branch 2 Resistor R2 = 12 Ohm */}
        <rect x="492" y="165" width="36" height="100" fill="#fbf7ef" />
        <polyline
          points="510,165 495,175 525,192 495,209 525,226 495,243 525,256 510,265"
          fill="none"
          stroke="#2e8b63"
          strokeWidth="3.6"
          strokeLinejoin="round"
        />
        <text x="538" y="210" fill="#1e1b17" fontSize="16" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          R2 = 12 Ω
        </text>
        <text x="538" y="232" fill="#5b5346" fontSize="13">Branch 2</text>

        {/* Junction Nodes */}
        <circle cx="305" cy="95" r="6" fill="#1e1b17" />
        <circle cx="305" cy="335" r="6" fill="#1e1b17" />

        {/* Current flow arrows */}
        <polygon points="274,95 262,88 262,102" fill="#c8413d" />
        <polygon points="415,95 403,88 403,102" fill="#c8413d" />
        <text x="320" y="382" textAnchor="middle" fill="#5b5346" fontSize="14">
          Use Ohm’s Law (I = V / R) and parallel branch current summation.
        </text>
      </svg>
    );
  }

  if (id === 'atmosphere') {
    return (
      <svg
        viewBox="0 0 640 420"
        className={className}
        role="img"
        aria-label="Atmospheric temperature profile graph showing altitude vs temperature across four layers"
      >
        <rect width="640" height="420" fill="#fbf7ef" />
        <text x="340" y="34" textAnchor="middle" fill="#1e1b17" fontSize="18" fontWeight="700">
          Vertical Temperature Profile of Earth’s Atmosphere
        </text>

        {/* Layer background bands */}
        <rect x="92" y="280" width="490" height="72" fill="#e7eff7" />
        <rect x="92" y="185" width="490" height="95" fill="#f0eadb" />
        <rect x="92" y="102" width="490" height="83" fill="#e5ebe8" />
        <rect x="92" y="56" width="490" height="46" fill="#ebe5f0" />

        {/* Axes */}
        <line x1="92" y1="56" x2="92" y2="352" stroke="#1e1b17" strokeWidth="2.5" />
        <line x1="92" y1="352" x2="582" y2="352" stroke="#1e1b17" strokeWidth="2.5" />

        {/* Horizontal dashed boundary lines */}
        <g stroke="#5b5346" strokeWidth="1" strokeDasharray="5 5">
          <line x1="92" y1="280" x2="582" y2="280" />
          <line x1="92" y1="185" x2="582" y2="185" />
          <line x1="92" y1="102" x2="582" y2="102" />
        </g>

        {/* Layer Labels */}
        <text x="106" y="322" fill="#1e1b17" fontSize="13" fontWeight="600">Layer A — Troposphere (0–12 km)</text>
        <text x="106" y="240" fill="#1e1b17" fontSize="13" fontWeight="600">Layer B — Stratosphere (12–50 km)</text>
        <text x="106" y="150" fill="#1e1b17" fontSize="13" fontWeight="600">Layer C — Mesosphere (50–85 km)</text>
        <text x="106" y="84" fill="#1e1b17" fontSize="13" fontWeight="600">Layer D — Thermosphere (85+ km)</text>

        {/* Temperature Curve */}
        <polyline
          points="440,352 242,280 242,265 390,185 150,102 520,56"
          fill="none"
          stroke="#c8413d"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Key Points */}
        <circle cx="440" cy="352" r="5" fill="#c8413d" />
        <circle cx="242" cy="280" r="5" fill="#c8413d" />
        <circle cx="390" cy="185" r="5" fill="#c8413d" />
        <circle cx="150" cy="102" r="5" fill="#c8413d" />

        {/* X ticks */}
        <g fontSize="12" fill="#3a352c" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          <text x="140" y="374">−90°C</text>
          <text x="255" y="374">−50°C</text>
          <text x="385" y="374">0°C</text>
          <text x="485" y="374">+30°C</text>
        </g>
        <text x="340" y="400" textAnchor="middle" fill="#1e1b17" fontSize="14" fontWeight="600">
          Temperature (°C) →
        </text>
        <text
          x="36"
          y="206"
          textAnchor="middle"
          transform="rotate(-90 36 206)"
          fill="#1e1b17"
          fontSize="14"
          fontWeight="600"
        >
          Altitude (km) →
        </text>
      </svg>
    );
  }

  if (id === 'tectonics') {
    return (
      <svg
        viewBox="0 0 640 420"
        className={className}
        role="img"
        aria-label="Cross-section of an oceanic-continental tectonic subduction zone"
      >
        <rect width="640" height="420" fill="#fbf7ef" />
        <text x="320" y="34" textAnchor="middle" fill="#1e1b17" fontSize="18" fontWeight="700">
          Convergent Plate Boundary Cross-Section
        </text>

        {/* Sky */}
        <rect x="34" y="58" width="572" height="106" fill="#dce8f2" />
        {/* Ocean water */}
        <rect x="34" y="138" width="286" height="40" fill="#689cc7" />
        {/* Continental crust */}
        <path
          d="M 285 168 L 320 128 L 372 118 L 398 76 L 426 116 L 478 122 L 606 122 L 606 238 L 330 238 Z"
          fill="#c9b493"
          stroke="#5e4b32"
          strokeWidth="2"
        />
        {/* Volcano magma conduit */}
        <path d="M 392 315 C 392 250 398 180 398 78 L 404 78 C 406 180 416 250 422 315 Z" fill="#c8413d" opacity="0.88" />
        {/* Ash puff */}
        <ellipse cx="401" cy="68" rx="22" ry="9" fill="#6b7280" opacity="0.55" />

        {/* Asthenosphere / Mantle */}
        <path d="M 34 238 L 606 238 L 606 382 L 34 382 Z" fill="#d99b66" opacity="0.72" />

        {/* Subducting Oceanic Plate */}
        <path
          d="M 34 176 L 265 176 C 320 176 365 220 438 382 L 370 382 C 308 248 278 216 230 216 L 34 216 Z"
          fill="#5c6f7e"
          stroke="#26333d"
          strokeWidth="2.5"
        />

        {/* Motion arrows */}
        <g stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round">
          <line x1="88" y1="196" x2="188" y2="196" />
          <polyline points="176,188 188,196 176,204" />
        </g>
        <g stroke="#1e1b17" strokeWidth="2.5" fill="none">
          <line x1="560" y1="158" x2="495" y2="158" />
          <polyline points="507,150 495,158 507,166" />
        </g>

        {/* Callout Markers */}
        <g fontFamily="Plus Jakarta Sans, sans-serif" fontSize="14" fontWeight="700" textAnchor="middle">
          <circle cx="150" cy="196" r="14" fill="#d99b26" stroke="#1e1b17" strokeWidth="2" />
          <text x="150" y="201" fill="#1e1b17">A</text>

          <circle cx="290" cy="176" r="14" fill="#d99b26" stroke="#1e1b17" strokeWidth="2" />
          <text x="290" y="181" fill="#1e1b17">B</text>

          <circle cx="401" cy="128" r="14" fill="#d99b26" stroke="#1e1b17" strokeWidth="2" />
          <text x="401" y="133" fill="#1e1b17">C</text>

          <circle cx="515" cy="306" r="14" fill="#d99b26" stroke="#1e1b17" strokeWidth="2" />
          <text x="515" y="311" fill="#1e1b17">D</text>
        </g>

        {/* Legend labels */}
        <g fontSize="12" fill="#1e1b17" fontWeight="600">
          <text x="54" y="164" fill="#ffffff">Ocean</text>
          <text x="488" y="198">Continental Crust</text>
          <text x="54" y="362">Upper Mantle (Asthenosphere)</text>
        </g>
      </svg>
    );
  }

  // Cell membrane transport diagram
  return (
    <svg
      viewBox="0 0 640 420"
      className={className}
      role="img"
      aria-label="Cell phospholipid bilayer diagram illustrating four membrane transport mechanisms"
    >
      <rect width="640" height="420" fill="#fbf7ef" />
      <text x="320" y="34" textAnchor="middle" fill="#1e1b17" fontSize="18" fontWeight="700">
        Membrane Transport Across a Phospholipid Bilayer
      </text>

      <text x="48" y="76" fill="#5b5346" fontSize="13" fontWeight="600">Extracellular Fluid (High Solute →)</text>
      <text x="48" y="366" fill="#5b5346" fontSize="13" fontWeight="600">Cytoplasm (Inside Cell)</text>

      {/* Phospholipid Bilayer bands */}
      <rect x="44" y="182" width="552" height="58" fill="#efe3c9" opacity="0.65" />
      {Array.from({ length: 24 }).map((_, i) => {
        const cx = 62 + i * 22.5;
        if (i === 7 || i === 8 || i === 13 || i === 14 || i === 18 || i === 19) return null;
        return (
          <g key={`lip-${i}`}>
            <line x1={cx - 3} y1="186" x2={cx - 3} y2="207" stroke="#9b7b46" strokeWidth="1.8" />
            <line x1={cx + 3} y1="186" x2={cx + 3} y2="207" stroke="#9b7b46" strokeWidth="1.8" />
            <circle cx={cx} cy="179" r="7" fill="#d99b26" stroke="#7d5814" strokeWidth="1.3" />
            <line x1={cx - 3} y1="215" x2={cx - 3} y2="236" stroke="#9b7b46" strokeWidth="1.8" />
            <line x1={cx + 3} y1="215" x2={cx + 3} y2="236" stroke="#9b7b46" strokeWidth="1.8" />
            <circle cx={cx} cy="243" r="7" fill="#d99b26" stroke="#7d5814" strokeWidth="1.3" />
          </g>
        );
      })}

      {/* A: Simple Diffusion (through lipids) */}
      <g>
        <circle cx="118" cy="126" r="7" fill="#2e8b63" />
        <circle cx="142" cy="112" r="7" fill="#2e8b63" />
        <circle cx="130" cy="144" r="7" fill="#2e8b63" />
        <line x1="130" y1="156" x2="130" y2="288" stroke="#2e8b63" strokeWidth="3" strokeDasharray="5 4" />
        <polygon points="130,296 123,283 137,283" fill="#2e8b63" />
        <text x="130" y="324" textAnchor="middle" fill="#1e1b17" fontSize="14" fontWeight="700">A · No ATP</text>
      </g>

      {/* B: Channel Protein (Facilitated Diffusion) */}
      <g>
        <rect x="210" y="160" width="22" height="102" rx="10" fill="#3575b8" />
        <rect x="252" y="160" width="22" height="102" rx="10" fill="#3575b8" />
        <circle cx="242" cy="120" r="8" fill="#3575b8" />
        <line x1="242" y1="134" x2="242" y2="288" stroke="#3575b8" strokeWidth="3" />
        <polygon points="242,296 235,283 249,283" fill="#3575b8" />
        <text x="242" y="324" textAnchor="middle" fill="#1e1b17" fontSize="14" fontWeight="700">B · Channel</text>
      </g>

      {/* C: Carrier / Active Transport Pump (ATP -> ADP) */}
      <g>
        <path d="M 342 162 C 330 198 330 226 342 260 L 368 260 C 356 226 356 198 368 162 Z" fill="#c8413d" />
        <path d="M 408 162 C 420 198 420 226 408 260 L 382 260 C 394 226 394 198 382 162 Z" fill="#c8413d" />
        <line x1="375" y1="296" x2="375" y2="128" stroke="#c8413d" strokeWidth="3.2" />
        <polygon points="375,118 368,131 382,131" fill="#c8413d" />
        <rect x="336" y="264" width="78" height="24" rx="5" fill="#fff0eb" stroke="#c8413d" strokeWidth="1.5" />
        <text x="375" y="280" textAnchor="middle" fill="#a82c28" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          ATP → ADP
        </text>
        <text x="375" y="324" textAnchor="middle" fill="#1e1b17" fontSize="14" fontWeight="700">C · Pump</text>
      </g>

      {/* D: Endocytosis / Osmosis label */}
      <g>
        <circle cx="486" cy="118" r="10" fill="#7c5cbf" />
        <line x1="486" y1="136" x2="486" y2="288" stroke="#7c5cbf" strokeWidth="3" />
        <polygon points="486,296 479,283 493,283" fill="#7c5cbf" />
        <text x="486" y="324" textAnchor="middle" fill="#1e1b17" fontSize="14" fontWeight="700">D · Aquaporin</text>
        <rect x="462" y="160" width="48" height="102" rx="14" fill="none" stroke="#7c5cbf" strokeWidth="4" />
      </g>

      <text x="320" y="394" textAnchor="middle" fill="#5b5346" fontSize="13">
        Arrows indicate net solute movement direction relative to concentration gradient.
      </text>
    </svg>
  );
}

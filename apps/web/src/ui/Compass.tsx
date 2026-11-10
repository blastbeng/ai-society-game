import type { Ephemeris } from '@ais/world';

interface Props {
  sun: Ephemeris;
  moon: Ephemeris;
  moonIllumination: number;
  size?: number;
}

function marker(ephemeris: Ephemeris, radius: number, cx: number, cy: number): { x: number; y: number; visible: boolean } {
  const rad = (ephemeris.azimuth * Math.PI) / 180;
  return {
    x: cx + Math.sin(rad) * radius,
    y: cy - Math.cos(rad) * radius,
    visible: ephemeris.altitude > -2,
  };
}

export function Compass({ sun, moon, moonIllumination, size = 148 }: Props) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 9;
  const sunMark = marker(sun, r * 0.78, cx, cy);
  const moonMark = marker(moon, r * 0.78, cx, cy);
  const ticks = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="compass" style={{ width: size, height: size }} aria-label="Compass, north up">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <radialGradient id="compassBg" cx="50%" cy="45%" r="60%">
            <stop offset="0" stopColor="rgba(17,30,50,.72)" />
            <stop offset="1" stopColor="rgba(7,13,25,.82)" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r} fill="url(#compassBg)" stroke="rgba(120,170,190,.22)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={r * 0.86} fill="none" stroke="rgba(120,170,190,.1)" strokeWidth="1" />
        {ticks.map((i) => {
          const a = (i / ticks.length) * Math.PI * 2;
          const major = i % 6 === 0;
          const r1 = r * (major ? 0.82 : 0.9);
          const r2 = r * 0.95;
          return (
            <line
              key={i}
              x1={cx + Math.sin(a) * r1}
              y1={cy - Math.cos(a) * r1}
              x2={cx + Math.sin(a) * r2}
              y2={cy - Math.cos(a) * r2}
              stroke={major ? 'rgba(210,230,235,.55)' : 'rgba(160,190,205,.25)'}
              strokeWidth={major ? 1.3 : 0.8}
            />
          );
        })}
        <circle cx={cx} cy={cy} r={2.2} fill="#57c7b8" />
        <line x1={cx} y1={cy - 6} x2={cx} y2={cy - r * 0.68} stroke="rgba(87,199,184,.45)" strokeWidth="1" strokeDasharray="2 3" />
        <text x={cx} y={12} textAnchor="middle" className="compass-n">N</text>
        <text x={size - 8} y={cy + 4} textAnchor="middle" className="compass-letter">E</text>
        <text x={cx} y={size - 4} textAnchor="middle" className="compass-letter">S</text>
        <text x={8} y={cy + 4} textAnchor="middle" className="compass-letter">W</text>

        <g opacity={sunMark.visible ? 1 : 0.28}>
          <circle cx={sunMark.x} cy={sunMark.y} r="5.2" fill="rgba(240,190,100,.2)" stroke="#f0be64" strokeWidth="1.2" />
          <circle cx={sunMark.x} cy={sunMark.y} r="1.8" fill="#f6cf7c" />
        </g>
        <g opacity={moonMark.visible ? 0.35 + moonIllumination * 0.65 : 0.2}>
          <circle cx={moonMark.x} cy={moonMark.y} r="4.6" fill="rgba(210,225,245,.14)" stroke="#c8d8ec" strokeWidth="1.1" />
          <circle cx={moonMark.x + (1 - moonIllumination) * 1.4} cy={moonMark.y - 0.8} r="2.1" fill="#dbe7f5" opacity={0.35 + moonIllumination * 0.65} />
        </g>
      </svg>
      <div className="compass-meta">
        <span className="sun-dot" /> {Math.round(sun.altitude)}°
        <span className="moon-dot" /> {Math.round(moon.altitude)}°
      </div>
    </div>
  );
}

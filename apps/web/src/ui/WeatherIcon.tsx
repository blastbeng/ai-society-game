import type { WeatherCategory } from '@ais/world';

export function WeatherIcon({ kind, size = 26 }: { kind: WeatherCategory; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    'aria-hidden': true,
  } as const;
  const stroke = { stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

  if (kind === 'clear') {
    return (
      <svg {...common}>
        <circle cx="16" cy="16" r="6" fill="rgba(240,190,100,.28)" stroke="#f0be64" strokeWidth="1.6" />
        <path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M24.5 7.5l-2.8 2.8M10.3 21.7l-2.8 2.8" stroke="#f0be64" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'snow') {
    return (
      <svg {...common}>
        <path d="M9.5 17.5a4.4 4.4 0 0 1 .7-8.7 6.1 6.1 0 0 1 11.6 1.6 3.7 3.7 0 0 1-.3 7.1Z" fill="rgba(180,205,225,.2)" stroke="#b4cde0" strokeWidth="1.6" />
        <g stroke="#dff1ff" strokeWidth="1.3" strokeLinecap="round">
          <path d="M11 22v4M9.3 23l3.4 2M12.7 23l-3.4 2" />
          <path d="M16 24v4M14.3 25l3.4 2M19.7 25l-3.4 2" />
          <path d="M21 22v4M19.3 23l3.4 2M22.7 23l-3.4 2" />
        </g>
      </svg>
    );
  }
  if (kind === 'storm') {
    return (
      <svg {...common}>
        <path d="M9.5 17.8a4.4 4.4 0 0 1 .7-8.7 6.1 6.1 0 0 1 11.6 1.6 3.7 3.7 0 0 1-.3 7.1Z" fill="rgba(90,110,140,.3)" stroke="#9fb2c8" strokeWidth="1.6" />
        <path d="m17 18-4 6h4l-2 5 7-8h-4l2-3Z" fill="#f0c568" stroke="#f0c568" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M8 22l-2 4M26 22l-2 4M12 19l-1.5 3M21 19l-1.5 3" stroke="#8fb8d8" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'rain' || kind === 'hail') {
    return (
      <svg {...common}>
        <path d="M9.5 17.5a4.4 4.4 0 0 1 .7-8.7 6.1 6.1 0 0 1 11.6 1.6 3.7 3.7 0 0 1-.3 7.1Z" fill="rgba(120,150,180,.22)" stroke="#9fb8cc" strokeWidth="1.6" />
        {kind === 'hail' ? (
          <g fill="#dff1ff">
            <circle cx="11" cy="23" r="1.4" />
            <circle cx="16" cy="26" r="1.4" />
            <circle cx="21" cy="23" r="1.4" />
          </g>
        ) : (
          <g stroke="#8fd0ee" strokeWidth="1.6" strokeLinecap="round">
            <path d="m11 21-1 4M16 22l-1 4M21 21l-1 4" />
          </g>
        )}
      </svg>
    );
  }
  if (kind === 'fog') {
    return (
      <svg {...common}>
        <path d="M8 14.5a4.4 4.4 0 0 1 .7-8.7 6.1 6.1 0 0 1 11.6 1.6 3.7 3.7 0 0 1-.3 7.1Z" fill="rgba(150,165,180,.16)" stroke="#a7b6c6" strokeWidth="1.5" />
        <path d="M6 20h19M8 24h16M10 28h12" stroke="#b9c6d2" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
      </svg>
    );
  }
  // cloudy
  return (
    <svg {...common}>
      <path d="M8.5 21.2a4.6 4.6 0 0 1 .7-9 6.3 6.3 0 0 1 12 1.6 3.9 3.9 0 0 1-.3 7.4Z" fill="rgba(140,160,180,.22)" stroke="#a9b9c9" strokeWidth="1.6" />
      <path d="M12 13.5a5 5 0 0 1 8.2-4" stroke="#8496aa" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function weatherKey(kind: WeatherCategory): string {
  return `weather${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;
}

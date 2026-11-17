import type { SVGProps } from 'react';

const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export function WorldIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.8 10.4c3.2 1.2 5.4 1.1 8.2-.4 2.9-1.6 5.2-1.7 8.2-.5" />
      <path d="M6.3 17.1c1.7-3.2 3.6-4.8 6.6-5.3 2.7-.4 4.4.2 6.2 1.7" />
      <path d="M12 3.6c-1.4 2.2-1.9 4.3-1.5 6.7.5 2.9 2 5 4.1 6.8" />
    </svg>
  );
}

export function ChronicleIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M6 4.5h10.5A2.5 2.5 0 0 1 19 7v13H7.5A2.5 2.5 0 0 1 5 17.5v-11A2 2 0 0 1 6 4.5Z" />
      <path d="M8 8.2h7M8 11.4h7M8 14.6h4.2" />
    </svg>
  );
}

/** A place on the map: the mark a record carries when it happened somewhere. */
export function PinIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M12 21s6-6.1 6-10.6a6 6 0 1 0-12 0C6 14.9 12 21 12 21Z" />
      <circle cx="12" cy="10.2" r="2.2" />
    </svg>
  );
}

export function CodexIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M5 5.2 12 3l7 2.2v12.4L12 20l-7-2.4Z" />
      <path d="M12 3v17M8 8.6l2.4.8M15.8 8.6l-2.4.8M8 12.2l2.4.8M15.8 12.2l-2.4.8" />
    </svg>
  );
}

export function InhabitantsIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="9" cy="8" r="2.6" />
      <circle cx="16.2" cy="9" r="2.1" />
      <path d="M4.2 19c.4-3 2.3-4.7 4.8-4.7s4.4 1.7 4.8 4.7" />
      <path d="M14 15.1c2.5-.7 5 .9 5.6 3.9" />
    </svg>
  );
}

export function AdminIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h8M16 17h4" />
      <circle cx="16" cy="7" r="1.8" />
      <circle cx="9" cy="12" r="1.8" />
      <circle cx="14" cy="17" r="1.8" />
    </svg>
  );
}

export function SettingsIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.2a7.6 7.6 0 0 0 0-2.4l2-1.5-2-3.4-2.4 1a7.7 7.7 0 0 0-2.1-1.2L14.5 3h-5l-.4 2.7c-.8.3-1.4.7-2.1 1.2l-2.4-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2.4l-2 1.5 2 3.4 2.4-1c.6.5 1.3.9 2.1 1.2l.4 2.7h5l.4-2.7c.8-.3 1.5-.7 2.1-1.2l2.4 1 2-3.4Z" />
    </svg>
  );
}

export function PauseIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <rect x="7" y="5.5" width="3.2" height="13" rx="1" />
      <rect x="13.8" y="5.5" width="3.2" height="13" rx="1" />
    </svg>
  );
}

export function PlayIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M8 5.8v12.4L18.3 12Z" />
    </svg>
  );
}

export function PlusIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M12 6v12M6 12h12" />
    </svg>
  );
}

export function MinusIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M6 12h12" />
    </svg>
  );
}

export function TargetIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  );
}

/** Words: a speech bubble, the same mark wherever the player addresses a body. */
export function TalkIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M5 5h14a1.6 1.6 0 0 1 1.6 1.6v7.2A1.6 1.6 0 0 1 19 15.4h-7.2L7.4 18.8v-3.4H5a1.6 1.6 0 0 1-1.6-1.6V6.6A1.6 1.6 0 0 1 5 5z" />
      <path d="M9 9h6.4M9 12h4" />
    </svg>
  );
}

/** The sheet behind the person: a mark, not a word. */
export function InfoIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 10.6v5.2M12 7.6v.6" />
    </svg>
  );
}

/** Sending a line: the mark of the composer, at every size. */
export function SendIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M4.5 12 20 4.5l-4.2 15.5-4.1-6-7.2-2Z" />
      <path d="M20 4.5 11.7 14" />
    </svg>
  );
}

/** The air warmed by the hand: a sun standing on the ground. */
export function HeatIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="9.5" r="3.4" />
      <path d="M12 2.8v1.8M12 14.4v1.8M5.6 9.5H3.9M20.1 9.5h-1.7M7.5 5l-1.2-1.2M17.7 15.2l-1.2-1.2M16.5 5l1.2-1.2M6.3 15.2l1.2-1.2" />
      <path d="M8.6 20.6h6.8" />
    </svg>
  );
}

/** The air cooled by the hand: the same mark, frozen. */
export function ColdIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M12 3v18M4.4 7.6l15.2 8.8M19.6 7.6 4.4 16.4" />
      <path d="m9.4 5.2 2.6 2 2.6-2M9.4 18.8l2.6-2 2.6 2" />
    </svg>
  );
}

/** The hand that carries matter: a bowl of food. */
export function FoodIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M3.6 11.4h16.8a8.4 8.4 0 0 1-5.2 7.2H8.8a8.4 8.4 0 0 1-5.2-7.2Z" />
      <path d="M8.2 8.4c0-1.3.9-2 2-2.6 1.2-.7 2-1.4 2-2.6" />
    </svg>
  );
}

/** The hand that carries water: a drop. */
export function DropIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M12 3.4c3.1 3.6 5.6 6.5 5.6 9.6a5.6 5.6 0 1 1-11.2 0c0-3.1 2.5-6 5.6-9.6Z" />
    </svg>
  );
}

export function CloseIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

export function ChevronIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function UserIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="8.5" r="3.2" />
      <path d="M5 20c.6-3.8 3.2-5.8 7-5.8s6.4 2 7 5.8" />
    </svg>
  );
}

export function MoonIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <path d="M19.5 14.6A7.7 7.7 0 0 1 9.4 4.5 8 8 0 1 0 19.5 14.6Z" />
    </svg>
  );
}

export function SunIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
    </svg>
  );
}

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#69d3c2" />
          <stop offset="1" stopColor="#2f8f9b" />
        </linearGradient>
      </defs>
      <path d="M32 4 57 18v28L32 60 7 46V18Z" fill="rgba(10,20,36,.82)" stroke="url(#lg)" strokeWidth="2.2" />
      <path d="M17 35c5-9.5 25-9.5 30 0" fill="none" stroke="#e8b86d" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M21 42c3.4-5.6 8-8.3 11-8.3s7.6 2.7 11 8.3" fill="none" stroke="#69d3c2" strokeWidth="2.2" strokeLinecap="round" opacity=".85" />
      <circle cx="32" cy="23" r="2.3" fill="#e8b86d" />
    </svg>
  );
}

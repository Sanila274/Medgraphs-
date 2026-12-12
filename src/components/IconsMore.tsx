import type { SVGProps } from 'react';

// Icons for food & activity, appointments & vaccines and import
// (same style as Icons.tsx: 24×24, 2px round strokes, lucide-style shapes).

type P = SVGProps<SVGSVGElement> & { size?: number };

const Svg = ({ size = 18, children, ...rest }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    {children}
  </svg>
);

export const IconRun = (p: P) => (
  <Svg {...p}>
    <circle cx="14" cy="4" r="2" />
    <path d="m6 20 3.5-5.5L13 16l2-5" />
    <path d="M8.5 9.5 12 7l3 3 3 1" />
    <path d="m12 7-2.5 7.5" />
  </Svg>
);
export const IconMeal = (p: P) => (
  <Svg {...p}>
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  </Svg>
);
export const IconBed = (p: P) => (
  <Svg {...p}>
    <path d="M2 4v16" />
    <path d="M2 8h18a2 2 0 0 1 2 2v10" />
    <path d="M2 17h20" />
    <path d="M6 8v9" />
  </Svg>
);
/** Appointment: calendar page with a tick. */
export const IconAppt = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4" />
    <path d="M8 2v4" />
    <path d="M3 10h18" />
    <path d="M8.5 15.5l2.5 2.5 4.5-5" />
  </Svg>
);
export const IconSyringe = (p: P) => (
  <Svg {...p}>
    <path d="m18 2 4 4" />
    <path d="m17 7 3-3" />
    <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5" />
    <path d="m9 11 4 4" />
    <path d="m5 19-3 3" />
    <path d="m14 4 6 6" />
  </Svg>
);
export const IconWatch = (p: P) => (
  <Svg {...p}>
    <rect x="6" y="6" width="12" height="12" rx="3" />
    <path d="M9 6 9.5 2h5L15 6" />
    <path d="m9 18 .5 4h5l.5-4" />
    <path d="M12 10v2l1 1" />
  </Svg>
);
export const IconTrend = (p: P) => (
  <Svg {...p}>
    <path d="M22 7 13.5 15.5 8.5 10.5 2 17" />
    <path d="M16 7h6v6" />
  </Svg>
);
export const IconBox = (p: P) => (
  <Svg {...p}>
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </Svg>
);

import { createContext, useContext } from 'react';

export type ResolvedTheme = 'light' | 'dark';
export const ThemeContext = createContext<ResolvedTheme>('light');

const PALETTES = {
  light: {
    sys: '#e11d48',
    dia: '#2563eb',
    hr: '#db2777',
    pulse: '#65a30d',
    weight: '#7c3aed',
    bmi: '#0891b2',
    bs: '#ea580c',
    dose: '#0d9488',
    grid: '#e5e9f0',
    axis: '#94a3b8',
    surface: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    taken: '#16a34a',
    missed: '#dc2626',
    unrecorded: '#cbd5e1',
  },
  dark: {
    sys: '#f43f5e',
    dia: '#3b82f6',
    hr: '#f472b6',
    pulse: '#84cc16',
    weight: '#a78bfa',
    bmi: '#22d3ee',
    bs: '#fb923c',
    dose: '#2dd4bf',
    grid: '#1f2937',
    axis: '#64748b',
    surface: '#111827',
    text: '#e5e9f2',
    muted: '#94a3b8',
    taken: '#4ade80',
    missed: '#f87171',
    unrecorded: '#334155',
  },
};

export type ChartPalette = (typeof PALETTES)['light'];

export function useChartPalette(): ChartPalette {
  return PALETTES[useContext(ThemeContext)];
}

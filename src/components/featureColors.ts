import { useContext } from 'react';
import { ThemeContext } from './theme';

// Chart colours for the newer sections, light and dark (kept apart from theme.ts).
const COLORS = {
  light: { steps: '#0891b2', active: '#16a34a', kcal: '#ea580c', sleep: '#6366f1', carbs: '#d97706', meal: '#db2777', ref: '#0d9488', event: '#7c3aed' },
  dark: { steps: '#22d3ee', active: '#4ade80', kcal: '#fb923c', sleep: '#818cf8', carbs: '#fbbf24', meal: '#f472b6', ref: '#2dd4bf', event: '#a78bfa' },
};
export type FeatureColors = (typeof COLORS)['light'];
export const useFeatureColors = (): FeatureColors => COLORS[useContext(ThemeContext)];

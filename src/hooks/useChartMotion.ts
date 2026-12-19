import { useReducedMotion } from 'framer-motion';

import { useFinance } from '@/context/finance-context';

/**
 * True when charts should skip Recharts animations.
 * Combines the OS reduced-motion preference with the in-app Appearance toggle.
 */
export function useChartMotion(): boolean {
  const systemPreference = useReducedMotion();
  const { state } = useFinance();
  return Boolean(systemPreference) || state.preferences.reduceMotion;
}

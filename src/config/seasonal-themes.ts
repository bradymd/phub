export const SEASONAL_THEMES = {
  winter: {
    appBackground: 'bg-gradient-to-br from-slate-100 via-sky-50 to-blue-100',
    panelBackdrop: 'bg-slate-900/40',
    panelSurface: 'bg-slate-50',
    loadingAccent: 'border-sky-600',
  },
} as const;

export type SeasonalThemeId = keyof typeof SEASONAL_THEMES;

// Keep the active choice central so a settings control can replace it later.
export const ACTIVE_SEASONAL_THEME: SeasonalThemeId = 'winter';
export const seasonalTheme = SEASONAL_THEMES[ACTIVE_SEASONAL_THEME];

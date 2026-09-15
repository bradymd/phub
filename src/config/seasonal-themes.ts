export const SEASONAL_THEMES = {
  winter: {
    appBackground: 'bg-gradient-to-br from-slate-200 via-sky-100 to-blue-200',
    panelBackdrop: 'rgba(15, 23, 42, 0.4)',
    panelSurface: '#f8fafc',
    loadingAccent: '#0284c7',
  },
  spring: {
    appBackground: 'bg-gradient-to-br from-emerald-200 via-lime-100 to-green-200',
    panelBackdrop: 'rgba(20, 83, 45, 0.38)',
    panelSurface: '#f0fdf4',
    loadingAccent: '#16a34a',
  },
  summer: {
    appBackground: 'bg-gradient-to-br from-sky-200 via-cyan-100 to-amber-200',
    panelBackdrop: 'rgba(8, 47, 73, 0.38)',
    panelSurface: '#eff6ff',
    loadingAccent: '#0891b2',
  },
  autumn: {
    appBackground: 'bg-gradient-to-br from-amber-200 via-orange-100 to-rose-200',
    panelBackdrop: 'rgba(67, 20, 7, 0.42)',
    panelSurface: '#fff7ed',
    loadingAccent: '#d97706',
  },
} as const;

export type SeasonalThemeId = keyof typeof SEASONAL_THEMES;

// Keep the active choice central so a settings control can replace it later.
export const ACTIVE_SEASONAL_THEME: SeasonalThemeId = 'winter';
export const seasonalTheme = SEASONAL_THEMES[ACTIVE_SEASONAL_THEME];

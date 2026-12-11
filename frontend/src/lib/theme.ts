export type ThemeMode = 'light' | 'dark' | 'system'
export type AccentChoice = 'blue' | 'gold' | 'cyan' | 'purple' | 'emerald'

const THEME_KEY = 'bidsure:theme'
const ACCENT_KEY = 'bidsure:accent'

export function resolveThemeMode(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') {
    return typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }
  return mode
}

export function getSavedTheme(): ThemeMode {
  const raw = localStorage.getItem(THEME_KEY)
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  return 'light'
}

export function getSavedAccent(): AccentChoice {
  const raw = localStorage.getItem(ACCENT_KEY)
  if (
    raw === 'blue' ||
    raw === 'gold' ||
    raw === 'cyan' ||
    raw === 'purple' ||
    raw === 'emerald'
  ) {
    return raw
  }
  return 'blue'
}

export function applyTheme(mode: ThemeMode, accent?: AccentChoice) {
  localStorage.setItem(THEME_KEY, mode)
  const resolved = resolveThemeMode(mode)
  document.documentElement.setAttribute('data-theme', resolved)
  if (accent) {
    localStorage.setItem(ACCENT_KEY, accent)
    document.documentElement.setAttribute('data-accent', accent)
  }
}
